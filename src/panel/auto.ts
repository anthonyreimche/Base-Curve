// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// The automatic curve (basecurve.c L2555-2765, libre-dt-lab 348375e9a): a
// 256-bin histogram of the camera's own embedded JPEG and a monotone Hermite
// curve of five nodes in the scene methods or seven in the display method,
// through the percentiles of that histogram. The two functions are the C in
// float arithmetic, as the oracle's float build runs it; the spreading of
// nodes that share an x is ours.

import type { BaseCurveParams } from "../params";
import { nodeFields, strictlyIncreasing, type Node } from "./nodes";

const f = Math.fround;

/** _compute_histogram_from_thumbnail (L2555-2572): 256 bins of the luminance of the pixels' bytes taken as
 *  gamma 2.2 (not the sRGB curve), `rgba` being 8-bit RGBA. */
export function histogramFromRgba(rgba: ArrayLike<number>): Uint32Array {
  const histogram = new Uint32Array(256);
  const c = f(2.2);
  for (let k = 0; k + 3 < rgba.length; k += 4) {
    const r = f(Math.pow(f(rgba[k] / 255), c));
    const g = f(Math.pow(f(rgba[k + 1] / 255), c));
    const b = f(Math.pow(f(rgba[k + 2] / 255), c));
    const y = f(f(f(f(0.2126) * r) + f(f(0.7152) * g)) + f(f(0.0722) * b));
    const bin = Math.trunc(f(y * 255));
    histogram[bin < 0 ? 0 : bin > 255 ? 255 : bin]++;
  }
  return histogram;
}

/** _compute_curve_nodes_from_histogram (L2574-2716). `displayMethod` is workflow_mode 0; any other is a scene
 *  method. The display rule has seven nodes, the scene rule five. */
export function curveNodesFromHistogram(histogram: ArrayLike<number>, displayMethod: boolean, highKey: boolean): [number, number][] {
  const inner = displayMethod ? 5 : 3;
  const inputPcts = (displayMethod ? [0.05, 0.18, 0.5, 0.82, 0.95] : [0.05, 0.5, 0.95]).map(f);
  let outputY = (displayMethod ? [0.035, 0.15, 0.45, 0.75, 0.9] : [0.035, 0.5, 0.95]).map(f);
  const nodes: [number, number][] = Array.from({ length: inner + 2 }, () => [0, 0]);
  nodes[inner + 1] = [1, 1];

  let total = 0;
  for (let i = 0; i < 256; i++) total += histogram[i];
  if (total === 0) {
    for (let p = 0; p < inner; p++) nodes[p + 1] = [outputY[p], outputY[p]];
    return nodes;
  }
  if (highKey) outputY = (displayMethod ? [0.21, 0.4, 0.63, 0.8, 0.85] : [0.2, 0.7, 0.96]).map(f);

  let cumsum = 0;
  let idx = 0;
  for (let i = 0; i < 256 && idx < inner; i++) {
    cumsum += histogram[i];
    const pct = f(f(cumsum) / f(total));
    while (idx < inner && pct >= inputPcts[idx]) {
      const force = f(displayMethod ? (idx <= 3 ? 0.6 : 0.4) : highKey ? 0.45 : 0.3);
      const histX = f(f(i) / 255);
      let x = f(outputY[idx] + f(f(histX - outputY[idx]) * force));
      if (idx > 0 && x <= nodes[idx][0]) x = f(nodes[idx][0] + f(0.01));
      else if (idx === 0 && x <= 0) x = f(0.01);
      nodes[idx + 1] = [Math.min(x, f(0.99)), outputY[idx]];
      idx++;
    }
  }
  for (; idx < inner; idx++) {
    const prev = nodes[idx][0];
    nodes[idx + 1] = [f(prev + f(f(1 - prev) / f(inner + 1 - idx))), outputY[idx]];
  }
  return nodes;
}

/** The params of an automatic curve: upstream's nodes, spread where its rule leaves two at one x (it caps a
 *  node at 0.99 and can put one beside the end node), as a monotone Hermite curve. */
export function autoCurveParams(histogram: ArrayLike<number>, displayMethod: boolean, highKey: boolean): Partial<BaseCurveParams> {
  const nodes: Node[] = strictlyIncreasing(curveNodesFromHistogram(histogram, displayMethod, highKey));
  return { ...nodeFields(nodes), curve_type: 2 };
}

export interface Rgba8 {
  readonly data: ArrayLike<number>;
  readonly width: number;
  readonly height: number;
}

/** The embedded preview's 8-bit RGBA, as the camera wrote it: no colour conversion and no orientation. */
export async function decodePreview(blob: Blob): Promise<Rgba8 | null> {
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: "none", imageOrientation: "none" });
  try {
    const { width, height } = bitmap;
    const ctx = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0);
    return { data: ctx.getImageData(0, 0, width, height).data, width, height };
  } finally {
    bitmap.close();
  }
}
