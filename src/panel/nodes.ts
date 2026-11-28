// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// The curve's nodes as the transform stores them: node_count and n0x ... n19y.

import { MAX_NODES, curveNodes, nodeKey, type BaseCurveParams } from "../params";

export type Node = readonly [number, number];

/** node_count and every node key for `nodes`: unused nodes are written as zero, as upstream's are. */
export function nodeFields(nodes: readonly Node[]): Partial<BaseCurveParams> {
  const out: Record<string, number> = { node_count: Math.min(nodes.length, MAX_NODES) };
  for (let k = 0; k < MAX_NODES; k++) {
    out[nodeKey(k, "x")] = nodes[k]?.[0] ?? 0;
    out[nodeKey(k, "y")] = nodes[k]?.[1] ?? 0;
  }
  // The loop wrote only node_count and the keys of the node fields.
  return out as Partial<BaseCurveParams>;
}

/** The first node_count nodes of `p`. */
export const readNodes = (p: BaseCurveParams): Node[] => curveNodes(p);

/** The identity curve a scene mode starts from (L844-848): a cubic spline through (0, 0), (0.5, 0.5), (1, 1). */
export const IDENTITY_NODES: readonly Node[] = [[0, 0], [0.5, 0.5], [1, 1]];

/** Nodes whose x rises by at least `gap` each: a later node that isn't far enough right is pushed right, and
 *  where that runs past the last node's room the earlier ones are pushed back left. The first and last keep
 *  their x. */
export function strictlyIncreasing(nodes: readonly Node[], gap = 1e-3): Node[] {
  const xs = nodes.map(([x]) => x);
  for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i], xs[i - 1] + gap);
  xs[xs.length - 1] = Math.max(nodes[nodes.length - 1][0], xs[xs.length - 1]);
  const last = xs.length - 1;
  xs[last] = Math.min(1, nodes[last][0]);
  for (let i = last - 1; i >= 0; i--) xs[i] = Math.min(xs[i], xs[i + 1] - gap);
  return nodes.map(([, y], i) => [xs[i], y]);
}
