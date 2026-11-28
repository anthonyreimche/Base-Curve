// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// Scroll on the image: the rule that turns a wheel notch over a pixel into a
// change of the curve (basecurve.c _hover_node_dist, _adjust_params_hover and
// the correction cursor's text, L3757-3821 and L3985-4032, libre-dt-lab
// 348375e9a).

import { curveValue, insertNode, toLog, type Edit } from "./graph-model";
import type { Node } from "./nodes";

/** One notch moves a node's y by 1/250 (L3978-3983). */
export const HOVER_STEP = 1 / 250;
/** The farthest a node may be from the pixel's abscissa, on the graph's axis, and still be the one moved. */
export const HOVER_REACH = 1 / 16;
/** Nodes this close to x = 0 or 1 are the curve's anchors, left alone by the hover. */
const ANCHOR_ZONE = 1e-3;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** _hover_node_dist: the node nearest `abscissa` on the graph's axis, anchors skipped, and its distance;
 *  -1 when every node is an anchor. */
export function nearestHoverNode(nodes: readonly Node[], abscissa: number, scale: number): { index: number; distance: number } {
  let distance = 1;
  let index = -1;
  nodes.forEach((n, k) => {
    if (n[0] < ANCHOR_ZONE || n[0] > 1 - ANCHOR_ZONE) return;
    const d = Math.abs(toLog(n[0], scale) - toLog(abscissa, scale));
    if (d < distance) {
      distance = d;
      index = k;
    }
  });
  return { index, distance };
}

/** _adjust_params_hover: the node nearest `abscissa` moved by `delta` in y, or, with none within HOVER_REACH,
 *  a new node added at the curve's value there (kept off the anchors) and moved. Null where nothing changes:
 *  20 nodes already, or no room for another. */
export function hoverAdjust(nodes: readonly Node[], type: number, abscissa: number, delta: number, scale: number): Edit | null {
  const near = nearestHoverNode(nodes, abscissa, scale);
  let at = nodes;
  let k = near.index;
  if (k < 0 || near.distance > HOVER_REACH) {
    const x = clamp(abscissa, ANCHOR_ZONE, 1 - ANCHOR_ZONE);
    const added = insertNode(nodes, x, curveValue(nodes, type, x));
    if (!added) return null;
    at = added.nodes;
    k = added.selected;
  }
  return { nodes: at.map((n, i): Node => (i === k ? [n[0], clamp(n[1] + delta, 0, 1)] : n)), selected: k };
}

/** The correction the curve makes at `abscissa`, in percent of the range: what the cursor reads (L4009-4018). */
export const correctionPercent = (nodes: readonly Node[], type: number, abscissa: number): number =>
  (curveValue(nodes, type, abscissa) - abscissa) * 100;

/** "%+.1f%%". */
export const formatCorrection = (percent: number): string => `${percent < 0 ? "-" : "+"}${Math.abs(percent).toFixed(1)}%`;
