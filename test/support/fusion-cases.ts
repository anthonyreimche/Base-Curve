// The oracle's process_fusion runs (fixtures.json "images", kind "fusion"):
// build.mjs's params for each, as the extension's, and its synthetic input.

import { CUBIC_SPLINE, MONOTONE_HERMITE } from "../../src/curve/spline";
import { commitParams, type Commit } from "../../src/derive";
import { BASE_CURVE_DEFAULTS, nodeKey, type BaseCurveParams } from "../../src/params";
import { syntheticImage } from "../reference/synthetic.mjs";
import raw from "../reference/fixtures.json";

export interface ImageStats {
  rad: number;
  levels: number;
  sums: number[];
  min: number;
  max: number;
  stride: number;
  sample: number[];
}

export interface FusionCase {
  kind: string;
  size: string;
  rad: number;
  profile: string;
  curve: string;
  fusion: number;
  stops: number;
  bias: number;
  preserve: number;
  mode: number;
  float: ImageStats;
  double: ImageStats;
  fullFloat?: number[];
}

const fx = raw as unknown as { images: FusionCase[]; inputs: { images: Record<string, { width: number; height: number }> } };

export const FUSION_CASES: readonly FusionCase[] = fx.images.filter((i) => i.kind === "fusion");

export const IDENTITY3: [number, number][] = [[0, 0], [0.5, 0.5], [1, 1]];
export const S_CURVE: [number, number][] = [[0, 0], [0.25, 0.15], [0.5, 0.5], [0.75, 0.88], [1, 1]];

export function withNodes(nodes: readonly (readonly [number, number])[], type: number, over: Partial<BaseCurveParams>): BaseCurveParams {
  const p: BaseCurveParams = { ...BASE_CURVE_DEFAULTS, node_count: nodes.length, curve_type: type, ...over };
  nodes.forEach(([x, y], k) => {
    p[nodeKey(k, "x")] = x;
    p[nodeKey(k, "y")] = y;
  });
  return p;
}

/** build.mjs's defaults(mode) with a case's fusion settings: shadow_lift 0 in mode 3, else 1. */
export function caseParams(c: Pick<FusionCase, "curve" | "fusion" | "stops" | "bias" | "preserve" | "mode">): BaseCurveParams {
  const over: Partial<BaseCurveParams> = {
    exposure_fusion: c.fusion,
    exposure_stops: c.stops,
    exposure_bias: c.bias,
    preserve_colors: c.preserve,
    workflow_mode: c.mode,
    shadow_lift: c.mode === 3 ? 0 : 1,
  };
  return c.curve === "S-curve" ? withNodes(S_CURVE, MONOTONE_HERMITE, over) : withNodes(IDENTITY3, CUBIC_SPLINE, over);
}

export const caseCommit = (c: FusionCase): Commit => commitParams(caseParams(c));

const images = new Map<string, { width: number; height: number; data: Float32Array }>();

/** The case's input: the synthetic image, RGBA, in the working space as the harness hands it to process(). */
export function caseImage(size: string): { width: number; height: number; data: Float32Array } {
  let image = images.get(size);
  if (!image) {
    const { width, height } = fx.inputs.images[size];
    image = { width, height, data: syntheticImage(width, height) };
    images.set(size, image);
  }
  return image;
}

export const caseName = (c: FusionCase): string =>
  `${c.size} rad ${c.rad} ${c.profile}, ${c.curve}, fusion ${c.fusion}, stops ${c.stops}, bias ${c.bias}, preserve ${c.preserve}, mode ${c.mode}`;
