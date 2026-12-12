// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// The curve graph (basecurve.c dt_iop_basecurve_draw and its handlers, L2885-3462)
// on core's NodeCurveEditor: the curve the pipe renders, on the log axes of the
// "Graph scale" slider, with upstream's editing rules, the picked luminance and
// the pointer's reading on the image. The selection is the panel's store's,
// shared with the node sliders and the on-image tool. Each gesture is one undo
// step under upstream's name for it.

import type { ReactElement } from "react";
import { buildCurve, lookup } from "../curve/lut";
import { MAX_NODES } from "../params";
import { api, h } from "../runtime";
import type { CurvePoint, NodeCurveAxis, NodeCurveEdit, NodeCurveMarker } from "../safelight";
import { ADD_MIN_GAP, KEY_STEP, NODE_GAP, middleNode, readout, toLin, toLog } from "./graph-model";
import { historyLabel } from "./history";
import { changedBag, readBag, resetCurve } from "./model";
import { nodeDetail, nodeFields, nodesDetail, readNodes, type Node } from "./nodes";
import type { CameraNames } from "./presets";
import { store } from "./store";

/** The history label for each edit the graph makes. */
export const EDIT_LABELS: Readonly<Record<NodeCurveEdit, string>> = {
  add: historyLabel("Add node"),
  move: historyLabel("Curve"),
  remove: historyLabel("Delete node"),
  flatten: historyLabel("Reset node"),
};

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Both axes through the log scale of the Graph scale slider. */
const logAxis = (scale: number): NodeCurveAxis => ({
  toPlot: (v) => toLog(v, scale),
  fromPlot: (p) => toLin(p, scale),
});

/** The picked luminance, while it is above 0, in the warning colour, and the curve's input under the pointer on
 *  the image, ringed where it meets the curve. */
function markersOf(picked: number | null, cursor: number | null, warning: string): NodeCurveMarker[] {
  const out: NodeCurveMarker[] = [];
  if (picked !== null && picked > 0) out.push({ x: Math.min(picked, 1), color: warning });
  if (cursor !== null) out.push({ x: cursor, onCurve: true });
  return out;
}

interface CurveGraphProps {
  /** The photo's camera, whose curve a double-click restores in the display method. */
  camera: CameraNames;
}

export function CurveGraph({ camera }: CurveGraphProps): ReactElement {
  const host = api();
  const scope = host.develop.useParamScope();
  const ui = store();
  const selected = ui((s) => s.selected);
  const scale = ui((s) => s.graphScale);
  const picked = ui((s) => s.picked);
  const cursor = ui((s) => s.cursor?.abscissa ?? null);
  const tokens = host.ui.useResolvedTokens();
  const p = readBag(scope.getParams());
  const nodes = readNodes(p);
  const curve = buildCurve(nodes, p.curve_type);

  const write = (next: CurvePoint[]) => {
    const fields = nodeFields(next.map((n): Node => [n.x, n.y]));
    scope.setParams(changedBag(scope.getParams(), fields));
  };

  const reset = () => {
    scope.setParams(changedBag(scope.getParams(), resetCurve(readBag(scope.getParams()), camera)));
    store().getState().setSelected(middleNode(readBag(scope.getParams()).node_count));
    scope.commit(historyLabel("Reset curve"), { detail: nodesDetail(readBag(scope.getParams())) });
  };

  const t = host.i18n.useT();

  return h(host.components.NodeCurveEditor<CurvePoint>, {
    label: t("Base curve"),
    nodes: nodes.map(([x, y]) => ({ x, y })),
    aspect: 1,
    evaluate: (x: number) => clamp01(lookup(curve, x)),
    axis: logAxis(scale),
    minGap: NODE_GAP,
    minNodes: 2,
    maxNodes: MAX_NODES,
    addGap: ADD_MIN_GAP,
    keyStep: KEY_STEP,
    wheelStep: KEY_STEP,
    dragPastRemoves: true,
    endsToCorners: true,
    selected,
    onSelect: (k: number) => store().getState().setSelected(k),
    selectOnHover: true,
    readout: (n: CurvePoint) => readout([n.x, n.y]),
    markers: markersOf(picked, cursor, tokens.warning),
    onChange: write,
    onCommit: (edit: NodeCurveEdit) => {
      const now = readBag(scope.getParams());
      const k = store().getState().selected;
      const moved = (edit === "move" || edit === "flatten") && k >= 0 && k < now.node_count;
      scope.commit(EDIT_LABELS[edit], { detail: moved ? nodeDetail(now, k) : nodesDetail(now) });
    },
    onReset: reset,
  });
}
