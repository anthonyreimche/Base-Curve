// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// The curve graph (basecurve.c dt_iop_basecurve_draw and its handlers, L2885-3462):
// the curve the pipe renders, drawn from the same table, on the log axes of
// the "Graph scale" slider, with its nodes, the picked luminance and the
// pointer's reading on the image. Editing follows graph-model.ts; a drag,
// a click or a double-click is one undo step, and wheel notches and key presses
// are one step after 400 ms without another. The wheel moves a node only with
// Shift held, so the panel scrolls under a plain wheel as it does anywhere.

import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, ReactElement } from "react";
import { MAX_NODES } from "../params";
import { api, h } from "../runtime";
import type { ResolvedTokens } from "../safelight";
import {
  KEY_STEP,
  addOnCurve,
  curveSamples,
  curveValue,
  dragNode,
  dragStep,
  insertNode,
  middleNode,
  nearestNode,
  nodePlot,
  nudgeNode,
  plotPoint,
  plotPosition,
  plotRect,
  readout,
  removeNode,
  speedMultiplier,
  toLin,
  toLog,
  type Edit,
  type PlotRect,
} from "./graph-model";
import { changedBag, readBag, resetCurve } from "./model";
import { nodeFields, readNodes, type Node } from "./nodes";
import type { CameraNames } from "./presets";
import { GRAPH_KEYS_TIP, GRAPH_TIP } from "./controls";
import { createCommitter } from "./schedule";
import { store } from "./store";

export interface Ink {
  fg: string;
  faint: string;
  pick: string;
  font: string;
}

/** The theme's colours for the graph: text for the curve and nodes, the subtle border for the grid, and the
 *  warning colour for the picked luminance, with the readout in the interface's small text. */
export const inkOf = (t: ResolvedTokens): Ink => ({
  fg: t.textPrimary,
  faint: t.borderSubtle,
  pick: t.warning,
  font: `${t.textXs} ${t.fontFamily}`,
});

export interface GraphView {
  nodes: readonly Node[];
  type: number;
  scale: number;
  /** The node drawn selected, or -1. */
  selected: number;
  /** The picked luminance, drawn as a vertical line while it is above 0. */
  picked: number | null;
  /** The curve's input under the pointer on the image, drawn as a line with the curve's value on it. */
  cursor: number | null;
}

export function drawGraph(ctx: CanvasRenderingContext2D, width: number, height: number, ink: Ink, v: GraphView): void {
  const r: PlotRect = plotRect(width, height);
  const at = (gx: number, gy: number) => plotPoint(gx, gy, r);
  const segment = (x0: number, y0: number, x1: number, y1: number) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };
  ctx.clearRect(0, 0, width, height);

  // The grid's four divisions sit where a linear graph's would, through the log axis.
  ctx.strokeStyle = ink.faint;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const g = toLog(i / 4, v.scale);
    const a = at(g, 0);
    const b = at(g, 1);
    segment(a.x, a.y, b.x, b.y);
    const c = at(0, g);
    const d = at(1, g);
    segment(c.x, c.y, d.x, d.y);
  }
  const from = at(0, 0);
  const to = at(1, 1);
  segment(from.x, from.y, to.x, to.y);

  if (v.picked !== null && v.picked > 0) {
    const p = at(toLog(Math.min(v.picked, 1), v.scale), 0);
    const top = at(toLog(Math.min(v.picked, 1), v.scale), 1);
    ctx.strokeStyle = ink.pick;
    ctx.lineWidth = 1.5;
    segment(p.x, p.y, top.x, top.y);
  }

  ctx.strokeStyle = ink.fg;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  curveSamples(v.nodes, v.type).forEach(([x, y], k) => {
    const p = at(toLog(x, v.scale), toLog(y, v.scale));
    if (k === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();

  ctx.fillStyle = ink.fg;
  ctx.lineWidth = 1.5;
  v.nodes.forEach((n, k) => {
    const g = nodePlot(n, v.scale);
    const p = at(g.gx, g.gy);
    ctx.beginPath();
    ctx.arc(p.x, p.y, k === v.selected ? 5 : 3, 0, 2 * Math.PI);
    if (k === v.selected) ctx.fill();
    else ctx.stroke();
  });

  if (v.cursor !== null) {
    const g = toLog(v.cursor, v.scale);
    const a = at(g, 0);
    const b = at(g, 1);
    ctx.strokeStyle = ink.fg;
    ctx.lineWidth = 1;
    segment(a.x, a.y, b.x, b.y);
    const c = at(g, toLog(curveValue(v.nodes, v.type, v.cursor), v.scale));
    ctx.beginPath();
    ctx.arc(c.x, c.y, 4, 0, 2 * Math.PI);
    ctx.stroke();
  }

  if (v.selected >= 0 && v.selected < v.nodes.length) {
    ctx.font = ink.font;
    ctx.fillStyle = ink.fg;
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText(readout(v.nodes[v.selected]), r.x + r.w - 4, r.y + r.h - 4);
  }
}

interface Drag {
  from: { mx: number; my: number };
  moved: boolean;
  /** The node was dragged past a neighbour and deleted, so the step is named as right-click names it. */
  deleted: boolean;
  /** The drag began on empty space and added the node it carries, so the step is named as Ctrl+click names it. */
  added: boolean;
}

interface CurveGraphProps {
  /** The photo's camera, whose curve a double-click restores in the display method. */
  camera: CameraNames;
}

export function CurveGraph({ camera }: CurveGraphProps): ReactElement {
  const host = api();
  const { useEffect, useLayoutEffect, useRef, useState } = host.react;
  const scope = host.develop.useParamScope();
  const ui = store();
  const selected = ui((s) => s.selected);
  const scale = ui((s) => s.graphScale);
  const picked = ui((s) => s.picked);
  const cursor = ui((s) => s.cursor);
  const p = readBag(scope.getParams());
  const nodes = readNodes(p);
  const tokens = host.ui.useResolvedTokens();
  // Accessibility ▸ Keyboard canvas editing, as the core tone curve follows it: off, the graph takes no focus and
  // no keys, and the app's own shortcuts keep theirs.
  const kbd = host.accessibility.useKeyboardCanvasEditing();
  const [width, setWidth] = useState(240);
  const [ring, setRing] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<Drag | null>(null);
  /** The pointer is over the graph, and a press is giving it focus: neither is a keyboard arrival. */
  const overRef = useRef(false);
  const pressingRef = useRef(false);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const [wheel] = useState(() => host.develop.createWheelSteps());
  const committer = useRef(createCommitter(() => scopeRef.current.commit("Curve"))).current;
  const height = width;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0].contentRect.width);
      if (w > 40) setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => () => committer.flush(), []);

  const shownSelected = selected >= 0 && selected < nodes.length ? selected : -1;
  const cursorAbscissa = cursor?.abscissa ?? null;
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGraph(ctx, width, height, inkOf(tokens), { nodes, type: p.curve_type, scale, selected: shownSelected, picked, cursor: cursorAbscissa });
  });

  // width is the drawing's CSS width, so zoomed client px map into drawing px; DPR plays no part.
  const positionAt = (el: HTMLCanvasElement, clientX: number, clientY: number) => {
    const b = el.getBoundingClientRect();
    const x = b.width > 0 ? ((clientX - b.left) * width) / b.width : clientX;
    const y = b.height > 0 ? ((clientY - b.top) * height) / b.height : clientY;
    return plotPosition(x, y, plotRect(width, height));
  };
  const position = (e: ReactPointerEvent<HTMLCanvasElement> | ReactMouseEvent<HTMLCanvasElement>) =>
    positionAt(e.currentTarget, e.clientX, e.clientY);

  const write = (edit: Edit) => {
    scopeRef.current.setParams(changedBag(scopeRef.current.getParams(), nodeFields(edit.nodes)));
    store().getState().setSelected(edit.selected);
  };
  const current = () => {
    const now = readBag(scopeRef.current.getParams());
    return { nodes: readNodes(now), type: now.curve_type, mode: now.workflow_mode, p: now };
  };
  const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

  const select = (index: number) => store().getState().setSelected(index);

  /** A node is selected when the graph has focus and none is: the last one, or the middle. */
  const selectOnFocus = () => {
    const { selected: now, lastSelected } = store().getState();
    const count = current().nodes.length;
    if (count === 0 || (now >= 0 && now < count)) return;
    select(lastSelected >= 0 && lastSelected < count ? lastSelected : middleNode(count));
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const pos = position(e);
    const { nodes: now, type } = current();
    // Where the press is, not where the last hover left the selection: a touch or a pen has no move before it.
    const sel = nearestNode(now, pos.mx, pos.my, scale);
    if (sel !== store().getState().selected) select(sel);
    pressingRef.current = true;
    e.currentTarget.focus({ preventScroll: true });
    pressingRef.current = false;
    if (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && sel === -1 && now.length < MAX_NODES) {
      const x = toLin(clamp01(pos.mx), scale);
      const edit = addOnCurve(now, x, curveValue(now, type, x));
      if (edit) {
        write(edit);
        scopeRef.current.commit("Add node");
      }
      return;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { from: pos, moved: false, deleted: false, added: false };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const pos = position(e);
    const { nodes: now } = current();
    const drag = dragRef.current;
    overRef.current = true;
    if (!drag || (e.buttons & 1) === 0) {
      const near = nearestNode(now, pos.mx, pos.my, scale);
      if (near !== store().getState().selected) select(near);
      return;
    }
    const sel = store().getState().selected;
    if (sel >= 0 && sel < now.length) {
      const step = dragStep(now[sel], drag.from, pos, scale);
      const edit = dragNode(now, sel, step.dx, step.dy);
      write(edit);
      drag.moved = true;
      if (edit.nodes.length < now.length) drag.deleted = true;
    } else if (sel === -1 && now.length < MAX_NODES) {
      // No node was near: a drag from empty space adds one at the pointer and takes it along.
      const edit = insertNode(now, toLin(clamp01(pos.mx), scale), toLin(clamp01(pos.my), scale));
      if (edit) {
        write(edit);
        drag.moved = true;
        drag.added = true;
      }
    }
    drag.from = pos;
  };

  const end = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.moved) scopeRef.current.commit(drag.deleted ? "Delete node" : drag.added ? "Add node" : "Curve");
  };

  const onContextMenu = (e: ReactMouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const { nodes: now } = current();
    const sel = store().getState().selected;
    if (sel < 0 || sel >= now.length) return;
    const edit = removeNode(now, sel);
    write(edit);
    scopeRef.current.commit(sel === 0 || sel === now.length - 1 ? "Reset node" : "Delete node");
  };

  const onDoubleClick = () => {
    const { p: now } = current();
    scopeRef.current.setParams(changedBag(scopeRef.current.getParams(), resetCurve(now, camera)));
    const count = readBag(scopeRef.current.getParams()).node_count;
    store().getState().setSelected(middleNode(count));
    scopeRef.current.commit("Reset curve");
  };

  // One notch or press moves the selected node by 0.001, and the run of them is one step.
  const nudge = (dx: number, dy: number) => {
    const { nodes: now } = current();
    const sel = store().getState().selected;
    if (sel < 0 || sel >= now.length) return false;
    write(nudgeNode(now, sel, dx, dy));
    committer.touch();
    return true;
  };

  const selectedNow = (count: number) => {
    const sel = store().getState().selected;
    return sel >= 0 && sel < count ? sel : -1;
  };

  /** Enter: a node on the curve halfway to the selected node's right-hand neighbour (its left-hand one for the
   *  last node), as the core's node curves add one. */
  const addAfterSelected = () => {
    const { nodes: now, type } = current();
    const k = selectedNow(now.length);
    if (k < 0 || now.length < 2) return;
    const x = k < now.length - 1 ? (now[k][0] + now[k + 1][0]) / 2 : (now[k - 1][0] + now[k][0]) / 2;
    const edit = insertNode(now, x, curveValue(now, type, x));
    if (!edit) return;
    committer.flush();
    write(edit);
    scopeRef.current.commit("Add node");
  };

  /** Delete: what a right-click does to the selected node, with the node before it selected after a delete. */
  const removeSelected = () => {
    const { nodes: now } = current();
    const k = selectedNow(now.length);
    if (k < 0) return;
    const edit = removeNode(now, k);
    committer.flush();
    write({ nodes: edit.nodes, selected: edit.selected === -2 ? Math.max(0, k - 1) : edit.selected });
    scopeRef.current.commit(k === 0 || k === now.length - 1 ? "Reset node" : "Delete node");
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLCanvasElement>) => {
    // The core's node curves' keys (CurveEditor, NodeCurveEditor). Held here, they keep the dock from scrolling.
    if (!e.ctrlKey && !e.altKey && !e.metaKey) {
      const count = current().nodes.length;
      const from = selectedNow(count);
      const edits: Record<string, () => void> = {
        PageUp: () => select(Math.min(count - 1, from + 1)),
        PageDown: () => select(Math.max(0, (from < 0 ? count : from) - 1)),
        Home: () => select(0),
        End: () => select(count - 1),
        Enter: addAfterSelected,
        Insert: addAfterSelected,
        "+": addAfterSelected,
        "=": addAfterSelected,
        Delete: removeSelected,
        Backspace: removeSelected,
      };
      const run = edits[e.key];
      if (run) {
        if (count > 0) run();
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }
    const step = KEY_STEP * speedMultiplier(e);
    const move: Record<string, [number, number]> = {
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
      ArrowRight: [step, 0],
      ArrowLeft: [-step, 0],
    };
    const m = move[e.key];
    if (!m || e.altKey || e.metaKey) return;
    if (nudge(m[0], m[1])) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  // Attached natively and non-passive: React's onWheel can't preventDefault. Shift+wheel moves the node under
  // the pointer (or, with the graph focused, the selected one); a plain wheel scrolls the panel, and Ctrl and
  // Cmd are left to zoom. Shift turns the wheel horizontal on some systems, which the wheel steps read.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || (e.deltaX === 0 && e.deltaY === 0)) return;
      const { nodes: now } = current();
      const pos = positionAt(el, e.clientX, e.clientY);
      const near = nearestNode(now, pos.mx, pos.my, scale);
      const chosen = near >= 0 ? near : document.activeElement === el ? store().getState().selected : -1;
      if (chosen < 0 || chosen >= now.length) return;
      e.preventDefault();
      e.stopPropagation();
      if (chosen !== store().getState().selected) select(chosen);
      const steps = wheel.push(e);
      if (steps !== 0) nudge(0, steps * KEY_STEP);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [width, scale]);

  return h(
    "div",
    { ref: wrapRef, style: { width: "100%" } },
    h("canvas", {
      ref: canvasRef,
      role: kbd ? "application" : "img",
      "aria-roledescription": kbd ? "curve graph" : undefined,
      tabIndex: kbd ? 0 : undefined,
      // The core's window shortcuts (photo stepping, culling) defer their bare keys to a focused target with it.
      "data-keyboard-capture": kbd ? "" : undefined,
      "aria-label": "Base curve",
      title: kbd ? `${GRAPH_TIP}\n${GRAPH_KEYS_TIP}` : GRAPH_TIP,
      style: {
        width: "100%",
        height,
        display: "block",
        borderRadius: 3,
        background: host.ui.tokens.surface0 ?? "var(--color-surface-0)",
        touchAction: "none",
        // The core's focus ring for a keyboard arrival; a press shows none.
        outline: ring && kbd ? `1px solid ${host.ui.tokens.textPrimary}` : "none",
        outlineOffset: 1,
        cursor: host.cursors.resolve("crosshair"),
      },
      onPointerDown,
      onPointerMove,
      onPointerUp: end,
      onLostPointerCapture: end,
      onPointerLeave: () => {
        overRef.current = false;
        committer.flush();
        // A node chosen from the keyboard stays while the graph has focus.
        if (!dragRef.current && document.activeElement !== canvasRef.current) store().getState().setSelected(-1);
      },
      onFocus: () => {
        if (pressingRef.current) return;
        setRing(true);
        selectOnFocus();
      },
      onBlur: () => {
        setRing(false);
        committer.flush();
        if (!overRef.current) store().getState().setSelected(-1);
      },
      onContextMenu,
      onDoubleClick,
      onKeyDown: kbd ? onKeyDown : undefined,
    }),
  );
}

