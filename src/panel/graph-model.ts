// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// The curve graph as arithmetic: the log scale of basecurve.c (L2869-2883),
// the plot's geometry and the node-editing rules of its mouse and keyboard
// handlers (L3091-3462, libre-dt-lab 348375e9a). Every function takes the
// nodes and returns the nodes the edit leaves; none of them writes anything.
// Two upstream habits are left out: x strictly rises in everything these
// return (upstream's slider, hover and auto-curve edits could leave nodes
// equal or out of order), and an end node is never deleted.

import { buildCurve, lookup } from "../curve/lut";
import { MAX_NODES } from "../params";
import type { Node } from "./nodes";

/** Nodes stay at least this far apart in x. */
export const NODE_GAP = 1e-3;
/** The radius, in plot units, within which hovering picks a node (L3208-3223). */
export const PICK_RADIUS = 0.04;
/** Ctrl+click refuses a new node closer than this in x to a neighbour (L3281-3282). */
export const ADD_MIN_GAP = 0.025;
/** One key press or wheel notch moves a node by this much (BASECURVE_DEFAULT_STEP). */
export const KEY_STEP = 0.001;

/** to_log (L2877): the graph's axis for a value in 0..1 at log base `scale`; the identity at 0. */
export const toLog = (x: number, scale: number): number => (scale > 0 ? Math.log(x * scale + 1) / Math.log(scale + 1) : x);

/** The inverse of toLog. Upstream's to_lin raises base - 1, so its drags and new nodes land off the pointer
 *  on the log graph; this raises base + 1. */
export const toLin = (x: number, scale: number): number => (scale > 0 ? (Math.pow(scale + 1, x) - 1) / scale : x);

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export interface PlotRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The inset around the plot, DT_GUI_CURVE_EDITOR_INSET's neighbour. */
export const INSET = 8;

export function plotRect(width: number, height: number): PlotRect {
  return { x: INSET, y: INSET, w: Math.max(1, width - 2 * INSET), h: Math.max(1, height - 2 * INSET) };
}

/** A pointer in the canvas's CSS px as a position in the plot, 0..1 to the right and 0..1 up. Unclamped. */
export const plotPosition = (px: number, py: number, r: PlotRect): { mx: number; my: number } => ({
  mx: (px - r.x) / r.w,
  my: 1 - (py - r.y) / r.h,
});

/** A position in the plot as canvas px. */
export const plotPoint = (gx: number, gy: number, r: PlotRect): { x: number; y: number } => ({ x: r.x + gx * r.w, y: r.y + (1 - gy) * r.h });

/** A node's place in the plot: both axes through the log scale. */
export const nodePlot = (n: Node, scale: number): { gx: number; gy: number } => ({ gx: toLog(n[0], scale), gy: toLog(n[1], scale) });

/** The node nearest the pointer within PICK_RADIUS of it in the plot (L3208-3223), or -1. The pointer is held
 *  inside the plot, as upstream clamps it. */
export function nearestNode(nodes: readonly Node[], mx: number, my: number, scale: number): number {
  const px = clamp01(mx);
  const py = clamp01(my);
  let best = PICK_RADIUS * PICK_RADIUS;
  let found = -1;
  nodes.forEach((n, k) => {
    const { gx, gy } = nodePlot(n, scale);
    const d = (py - gy) * (py - gy) + (px - gx) * (px - gx);
    if (d < best) {
      best = d;
      found = k;
    }
  });
  return found;
}

/** Where a new node at x goes in the order: the index of the first node to its right (_add_node, L3091). */
function insertionIndex(nodes: readonly Node[], x: number): number {
  const i = nodes.findIndex((n) => n[0] > x);
  return i < 0 ? nodes.length : i;
}

export interface Edit {
  readonly nodes: Node[];
  /** The index selected afterwards: the node an edit moved or added, -1 for none, -2 after a delete, which
   *  keeps the same press from adding a node at once. */
  readonly selected: number;
}

/** A node added at (x, y), held at least NODE_GAP from its neighbours in x; null with the maximum already
 *  there or no room between them. */
export function insertNode(nodes: readonly Node[], x: number, y: number): Edit | null {
  if (nodes.length >= MAX_NODES) return null;
  const i = insertionIndex(nodes, x);
  const lo = i > 0 ? nodes[i - 1][0] + NODE_GAP : 0;
  const hi = i < nodes.length ? nodes[i][0] - NODE_GAP : 1;
  if (lo > hi) return null;
  const at: Node = [Math.min(hi, Math.max(lo, x)), clamp01(y)];
  return { nodes: [...nodes.slice(0, i), at, ...nodes.slice(i)], selected: i };
}

const replaceAt = (nodes: readonly Node[], k: number, n: Node): Node[] => nodes.map((m, i) => (i === k ? n : m));
const without = (nodes: readonly Node[], k: number): Node[] => nodes.filter((_, i) => i !== k);

/** Node k moved by (dx, dy) in a drag (_move_point_internal and sanity_check, L3120-3147, L3376-3406): a
 *  middle node dragged past a neighbour is deleted; an end node stops short of its neighbour instead. */
export function dragNode(nodes: readonly Node[], k: number, dx: number, dy: number): Edit {
  const x = clamp01(nodes[k][0] + dx);
  const y = clamp01(nodes[k][1] + dy);
  const last = nodes.length - 1;
  if (k > 0 && k < last && (x <= nodes[k - 1][0] || x >= nodes[k + 1][0])) return { nodes: without(nodes, k), selected: -2 };
  return { nodes: replaceAt(nodes, k, [clampBetween(nodes, k, x), y]), selected: k };
}

/** A key press, a wheel notch or a slider moving node k: held between its neighbours, never deleting. */
export function nudgeNode(nodes: readonly Node[], k: number, dx: number, dy: number): Edit {
  return { nodes: replaceAt(nodes, k, [clampBetween(nodes, k, nodes[k][0] + dx), clamp01(nodes[k][1] + dy)]), selected: k };
}

/** Node k's x or y set to `value`, held to the plot and between its neighbours in x. */
export function setNode(nodes: readonly Node[], k: number, axis: "x" | "y", value: number): Edit {
  const n: Node = axis === "x" ? [clampBetween(nodes, k, value), nodes[k][1]] : [nodes[k][0], clamp01(value)];
  return { nodes: replaceAt(nodes, k, n), selected: k };
}

function clampBetween(nodes: readonly Node[], k: number, x: number): number {
  const lo = k > 0 ? nodes[k - 1][0] + NODE_GAP : 0;
  const hi = k < nodes.length - 1 ? nodes[k + 1][0] - NODE_GAP : 1;
  return Math.min(Math.max(x, lo), Math.max(hi, lo));
}

/** The drag's step in the curve's own units. Upstream keeps the node under the pointer through the log axes by
 *  translating the pointer; the same follows from moving the node along the log axes by the pointer's step
 *  (positions in the plot, up positive in y). */
export function dragStep(
  n: Node,
  from: { readonly mx: number; readonly my: number },
  to: { readonly mx: number; readonly my: number },
  scale: number,
): { dx: number; dy: number } {
  return {
    dx: toLin(toLog(n[0], scale) + (to.mx - from.mx), scale) - n[0],
    dy: toLin(toLog(n[1], scale) + (to.my - from.my), scale) - n[1],
  };
}

/** Ctrl+click on the curve (L3256-3318): a node at x, on the curve at that x, refused within ADD_MIN_GAP of a
 *  neighbour in x; `y` is the curve's value there. */
export function addOnCurve(nodes: readonly Node[], x: number, y: number): Edit | null {
  const i = insertionIndex(nodes, x);
  if ((i > 0 && x - nodes[i - 1][0] <= ADD_MIN_GAP) || (i < nodes.length && nodes[i][0] - x <= ADD_MIN_GAP)) return null;
  return insertNode(nodes, x, y);
}

/** Right click on node k (L3349-3372): an end node goes back to its corner, any other node is deleted. A curve
 *  keeps two nodes. */
export function removeNode(nodes: readonly Node[], k: number): Edit {
  if (k === 0) return { nodes: replaceAt(nodes, 0, [0, 0]), selected: k };
  if (k === nodes.length - 1) return { nodes: replaceAt(nodes, k, [1, 1]), selected: k };
  return { nodes: without(nodes, k), selected: -2 };
}

/** The node a reset selects: the middle one, `nodes / 2` (L3335-3346). */
export const middleNode = (count: number): number => Math.floor(count / 2);

/** The shift and Ctrl multipliers of a key press or notch (dt_accel_get_speed_multiplier): 10 and 0.1. */
export const speedMultiplier = (e: { shiftKey: boolean; ctrlKey: boolean }): number => (e.shiftKey ? 10 : 1) * (e.ctrlKey ? 0.1 : 1);

/** The selected node's readout (L2944-2977): x and y in percent, then y - x, to the one decimal the Node x
 *  and Node y sliders show. */
export function readout(n: Node): string {
  const s = (v: number) => (v * 100).toFixed(1);
  const diff = Number(((n[1] - n[0]) * 100).toFixed(1));
  return `${s(n[0])} / ${s(n[1])} (${diff >= 0 ? "+" : "-"}${Math.abs(diff).toFixed(1)})`;
}

/** The curve the pipe renders, in `samples` + 1 points over 0..1: its table below 1 and its extrapolation from 1
 *  on (lut.ts), held to the graph. */
export function curveSamples(nodes: readonly Node[], type: number, samples = 255): [number, number][] {
  const curve = buildCurve(nodes, type);
  return Array.from({ length: samples + 1 }, (_, i): [number, number] => {
    const x = i / samples;
    return [x, clamp01(lookup(curve, x))];
  });
}

/** The curve's value at x, for a node added there and for the readout beside the pointer. */
export const curveValue = (nodes: readonly Node[], type: number, x: number): number => clamp01(lookup(buildCurve(nodes, type), x));
