import { describe, expect, it } from "vitest";
import fixtures from "./reference/fixtures.json";
import { autoCurveParams, curveNodesFromHistogram, decodePreview, histogramFromRgba } from "../src/panel/auto";
import { MONOTONE_HERMITE } from "../src/curve/spline";
import { BASE_CURVE_PARAMS, curveNodes } from "../src/params";
import { readParams } from "../src/param-table";

const bytes = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16));
const nine = (v: number) => Number(Math.fround(v).toPrecision(9));
const read = (patch: object) => readParams(BASE_CURVE_PARAMS, patch as Record<string, number>);

describe("the histogram builder", () => {
  it("bins the oracle's images as the C does", () => {
    for (const img of fixtures.histogramBuilder) {
      const rgba = bytes(img.rgba);
      expect(rgba.length).toBe(img.width * img.height * 4);
      const h = histogramFromRgba(rgba);
      const bins = [...h].flatMap((n, i) => (n ? [[i, n]] : []));
      expect(bins, img.name).toEqual(img.bins);
      expect(h.reduce((a, b) => a + b, 0)).toBe(img.total);
    }
  });
});

describe("the curve nodes from a histogram", () => {
  const histograms = new Map(fixtures.histograms.map((h) => [h.name, h.bins]));

  it("are the oracle's float nodes for each histogram, mode and key", () => {
    expect(fixtures.histogramNodes).toHaveLength(40);
    for (const c of fixtures.histogramNodes) {
      const nodes = curveNodesFromHistogram(histograms.get(c.name)!, c.mode === 0, c.highKey);
      expect(nodes.map(([x, y]) => [nine(x), nine(y)]), `${c.name} mode ${c.mode} high key ${c.highKey}`).toEqual(c.float);
    }
  });

  it("are seven nodes in the display method and five in the scene methods, with the ends at the corners", () => {
    const bins = fixtures.histograms[1].bins;
    const display = curveNodesFromHistogram(bins, true, false);
    const scene = curveNodesFromHistogram(bins, false, false);
    expect([display.length, scene.length]).toEqual([7, 5]);
    for (const n of [display, scene]) {
      expect(n[0]).toEqual([0, 0]);
      expect(n[n.length - 1]).toEqual([1, 1]);
    }
  });
});

describe("the automatic curve's params", () => {
  it("are a monotone Hermite curve with strictly rising x, where upstream's rule would double a node", () => {
    const crowded = new Array<number>(256).fill(0);
    crowded[255] = 100;
    const p = read(autoCurveParams(crowded, false, true));
    expect(p.curve_type).toBe(MONOTONE_HERMITE);
    expect(p.node_count).toBe(5);
    const nodes = curveNodes(p);
    for (let k = 1; k < nodes.length; k++) expect(nodes[k][0], `node ${k}`).toBeGreaterThan(nodes[k - 1][0]);
    expect(nodes[4]).toEqual([1, 1]);
  });

  it("rise strictly for every oracle histogram in every method", () => {
    for (const h of fixtures.histograms) {
      for (const display of [true, false]) {
        for (const highKey of [true, false]) {
          const nodes = curveNodes(read(autoCurveParams(h.bins, display, highKey)));
          expect(nodes.length).toBe(display ? 7 : 5);
          for (let k = 1; k < nodes.length; k++) expect(nodes[k][0], `${h.name} ${k}`).toBeGreaterThan(nodes[k - 1][0]);
        }
      }
    }
  });
});

describe("decoding the embedded preview", () => {
  it("asks for the camera's own bytes, with no colour conversion and no orientation", async () => {
    const asked: unknown[] = [];
    let closed = false;
    const pixels = Uint8ClampedArray.from([1, 2, 3, 255]);
    Object.assign(globalThis, {
      createImageBitmap: async (_b: Blob, opts: unknown) => {
        asked.push(opts);
        return { width: 1, height: 1, close: () => void (closed = true) };
      },
      OffscreenCanvas: class {
        getContext() {
          return { drawImage: () => undefined, getImageData: () => ({ data: pixels }) };
        }
      },
    });
    const out = await decodePreview(new Blob(["x"]));
    expect(asked).toEqual([{ colorSpaceConversion: "none", imageOrientation: "none" }]);
    expect(out).toEqual({ data: pixels, width: 1, height: 1 });
    expect(closed).toBe(true);
  });
});
