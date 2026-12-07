// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// The develop canvas's two on-image tools, one at a time: the luminance picker
// (basecurve.c color_picker_apply, L2774-2787) and scroll on the image
// (_adjust_params_hover and gui_post_expose, L3755-4032). While one is on the
// extension holds the canvas with a zoomable tool that takes the pointer and
// the wheel; core hands Ctrl, Cmd and Space to pan and zoom, and Esc ends the
// tool. Both read the scene-linear colour the transform receives from one
// frame captured in linear Rec.2020 (capture.ts). That capture is a GPU read-back, so it never runs while
// the user is dragging a slider or easing a zoom: an edit upstream or a new view
// only makes the held frame stale, and a new one is read when the pointer is
// next on the image (or once the view and edits have been quiet for a moment).

import type { CSSProperties, ReactElement, PointerEvent as ReactPointerEvent } from "react";
import { BASE_CURVE_ID } from "../transform";
import type { CanvasTool, DevelopState, OverlayPoint, OverlayRect, OverlayRect2 } from "../safelight";
import { api, h } from "../runtime";
import {
  createSceneCache,
  hoverAbscissa,
  meanColour,
  rec709Luminance,
  sceneKey,
  windowUv,
  type SceneFrame,
} from "./capture";
import { HOVER_STEP, correctionPercent, formatCorrection, hoverAdjust } from "./hover-model";
import { historyLabel } from "./history";
import { changedBag, readBag } from "./model";
import { nodeFields, nodesDetail, readNodes } from "./nodes";
import { COMMIT_DELAY_MS, createCommitter } from "./schedule";
import { store, type ViewGeometry } from "./store";

/** How long the view and the edits upstream of the transform stay quiet before a stale frame is read again. */
export const CAPTURE_SETTLE_MS = 250;
export const SCROLL_LABEL = historyLabel("Curve");
const REC2020 = { encoding: "linear", primaries: "rec2020" } as const;

const sceneCache = createSceneCache();
/** When the held frame last went stale. */
let staleAt = Number.NEGATIVE_INFINITY;
/** Reads a stale frame again after a quiet moment, then measures what the tools show from it. */
const settle = createCommitter(() => void refresh(), CAPTURE_SETTLE_MS);

/** The develop store's view of what the scene frame depends on, as one key; the same key for the same
 *  objects, which the store replaces rather than mutates. */
let keyMemo: { params: unknown; bag: unknown; photo: string | null; nonce: number; key: string } | null = null;

function keyNow(state: DevelopState): string {
  const nonce = store().getState().view.nonce;
  const params = state.previewParams ?? state.params;
  const bag = state.previewParamBag ?? state.paramBag;
  if (keyMemo && keyMemo.params === params && keyMemo.bag === bag && keyMemo.photo === state.photoId && keyMemo.nonce === nonce) return keyMemo.key;
  const key = sceneKey(state, nonce);
  keyMemo = { params, bag, photo: state.photoId, nonce, key };
  return key;
}

/** The scene frame held for the photo as it is now, or null while there is none (not captured yet, or an edit
 *  upstream of the transform or the view has made it stale). */
export function sceneNow(): SceneFrame | null {
  const frame = sceneCache.peek(keyNow(api().stores.useDevelopStore.getState()));
  return frame && frame.nonce === store().getState().view.nonce ? frame : null;
}

/** The scene frame for the photo as it is now, captured if it isn't held. Null without float render targets,
 *  before the view has laid out, with no photo, or where the capture fails. */
export async function ensureScene(retry = false): Promise<SceneFrame | null> {
  const host = api();
  const capture = host.develop.captureFloatFrame;
  const { rect, nonce } = store().getState().view;
  if (!capture || !rect) return null;
  const state = host.stores.useDevelopStore.getState();
  if (!state.photoId) return null;
  const key = keyNow(state);
  try {
    // A hover preview's bag goes with its params, the pair the key is made from.
    const options = state.previewParamBag ? { point: "scene" as const, space: REC2020, paramBag: state.previewParamBag } : { point: "scene" as const, space: REC2020 };
    return await sceneCache.ensure(key, rect, nonce, () => capture(state.previewParams ?? state.params, options), retry);
  } catch {
    return null;
  }
}

export function forgetScene(): void {
  settle.cancel();
  sceneCache.clear();
  staleAt = Number.NEGATIVE_INFINITY;
}

/** The frame went stale: an edit upstream of the transform or a new view. Nothing is captured now; the readout
 *  that depended on it is dropped, and a new frame is read once things are quiet if a tool is watching. */
function markStale(): void {
  staleAt = Date.now();
  const { mode, cursor, pickArea, setCursor } = store().getState();
  if (mode === "hover" && cursor) {
    if (cursor.abscissa !== null) setCursor({ local: cursor.local, abscissa: null });
    settle.touch();
  } else if (mode === "pick" && pickArea) settle.touch();
}

/** The pointer is on the image with no frame to read: capture now if the view has been quiet, else when it is. */
function wantFrame(): void {
  if (Date.now() - staleAt >= CAPTURE_SETTLE_MS) void refresh();
  else settle.touch();
}

async function refresh(): Promise<void> {
  const dev = api().stores.useDevelopStore;
  const photo = dev.getState().photoId;
  const scene = await ensureScene();
  if (!scene || dev.getState().photoId !== photo) return;
  const { mode, cursor, setCursor } = store().getState();
  measurePick(scene);
  if (mode === "hover" && cursor) setCursor({ local: cursor.local, abscissa: abscissaAt(scene, cursor.local) });
}

const abscissaAt = (scene: SceneFrame, at: { x: number; y: number }): number | null => {
  const uv = windowUv(at, scene.rect);
  return uv ? hoverAbscissa(meanColour(scene.frame, uv.u, uv.v, uv.u, uv.v)) : null;
};

const imageOf = (view: ViewGeometry, rect: OverlayRect, p: OverlayPoint): OverlayPoint =>
  view.toImage ? view.toImage(p.x, p.y) : { x: (p.x - rect.x) / rect.w, y: (p.y - rect.y) / rect.h };
const canvasOf = (view: ViewGeometry, rect: OverlayRect, uv: OverlayPoint): OverlayPoint =>
  view.toScreen ? view.toScreen(uv.x, uv.y) : { x: rect.x + uv.x * rect.w, y: rect.y + uv.y * rect.h };

/** The luminance of the frame's pixels from `from` to `to` (canvas px), or null where `from` is off the frame. */
function luminanceOf(scene: SceneFrame, from: OverlayPoint, to: OverlayPoint): number | null {
  const a = windowUv(from, scene.rect);
  const b = windowUv(to, scene.rect, true);
  return a && b ? rec709Luminance(meanColour(scene.frame, a.u, a.v, b.u, b.v)) : null;
}

/** The picked point or area measured again in a frame captured since: the marker follows what is under it. */
function measurePick(scene: SceneFrame): void {
  const { mode, pickArea, view, setPicked } = store().getState();
  if (mode !== "pick" || !pickArea || scene.nonce !== view.nonce) return;
  const luminance = luminanceOf(scene, canvasOf(view, scene.rect, pickArea.from), canvasOf(view, scene.rect, pickArea.to));
  if (luminance !== null) setPicked(luminance, pickArea);
}

function PickTool(_props: { rect: OverlayRect2 }): ReactElement {
  const host = api();
  const { useRef, useState } = host.react;
  const start = useRef<{ x: number; y: number } | null>(null);
  const [box, setBox] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  const local = (e: ReactPointerEvent<HTMLDivElement>) => host.develop.framePoint(e.currentTarget, e.clientX, e.clientY);

  const finish = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const dev = host.stores.useDevelopStore;
    const photo = dev.getState().photoId;
    // A press is the user asking, so a capture that failed is tried again.
    const scene = await ensureScene(true);
    const { mode, view, setPicked } = store().getState();
    // The photo, the tool or the view may have changed while the capture ran.
    if (!scene || mode !== "pick" || scene.nonce !== view.nonce || dev.getState().photoId !== photo) return;
    const b = windowUv(to, scene.rect, true);
    if (!b) return;
    const end = { x: scene.rect.x + b.u * scene.rect.w, y: scene.rect.y + b.v * scene.rect.h };
    const luminance = luminanceOf(scene, from, end);
    if (luminance === null) return;
    setPicked(luminance, { from: imageOf(view, scene.rect, from), to: imageOf(view, scene.rect, end) });
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const at = local(e);
    start.current = at;
    setBox({ x0: at.x, y0: at.y, x1: at.x, y1: at.y });
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const from = start.current;
    if (!from) return;
    const at = local(e);
    setBox({ x0: from.x, y0: from.y, x1: at.x, y1: at.y });
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const from = start.current;
    start.current = null;
    setBox(null);
    if (from) void finish(from, local(e));
  };

  const style: CSSProperties = { position: "absolute", inset: 0, cursor: host.cursors.resolve("pick"), touchAction: "none" };
  const area = box && (Math.abs(box.x1 - box.x0) > 2 || Math.abs(box.y1 - box.y0) > 2) ? box : null;
  return h(
    "div",
    { "data-testid": "bc-pick", style, onPointerDown, onPointerMove, onPointerUp, onLostPointerCapture: () => ((start.current = null), setBox(null)) },
    area
      ? h("div", {
          "data-testid": "bc-pick-area",
          style: {
            position: "absolute",
            left: Math.min(area.x0, area.x1),
            top: Math.min(area.y0, area.y1),
            width: Math.abs(area.x1 - area.x0),
            height: Math.abs(area.y1 - area.y0),
            // The graph's pick line takes the same colour.
            border: `1px dashed ${host.ui.tokens.warning}`,
            pointerEvents: "none",
          },
        })
      : null,
  );
}

function HoverTool(_props: { rect: OverlayRect2 }): ReactElement {
  const host = api();
  const { useEffect, useRef, useState } = host.react;
  const dev = host.stores.useDevelopStore;
  const ui = store();
  const cursor = ui((s) => s.cursor);
  const bag = dev((s) => s.paramBag);
  const ref = useRef<HTMLDivElement | null>(null);
  const [wheel] = useState(() => host.develop.createWheelSteps());
  const edited = useRef(false);
  const committer = useRef(
    createCommitter(() => {
      wheel.reset();
      if (!edited.current) return;
      edited.current = false;
      void dev.getState().commitEdit(SCROLL_LABEL, { detail: nodesDetail(readBag(dev.getState().paramBag)) });
    }, COMMIT_DELAY_MS),
  ).current;
  useEffect(() => () => committer.flush(), []);

  // Attached natively and non-passive: React's onWheel can't preventDefault. Ctrl and Cmd still zoom.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      const at = store().getState().cursor;
      if (!at || at.abscissa === null || (e.deltaX === 0 && e.deltaY === 0)) return;
      e.preventDefault();
      e.stopPropagation();
      committer.touch();
      const steps = wheel.push(e);
      for (let i = 0; i < Math.abs(steps); i++) {
        const p = readBag(dev.getState().paramBag);
        const edit = hoverAdjust(readNodes(p), p.curve_type, at.abscissa, Math.sign(steps) * HOVER_STEP, store().getState().graphScale);
        if (!edit) break;
        dev.getState().setDynParams(changedBag(dev.getState().paramBag, nodeFields(edit.nodes)));
        store().getState().setSelected(edit.selected);
        edited.current = true;
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const at = host.develop.framePoint(e.currentTarget, e.clientX, e.clientY);
    const scene = sceneNow();
    ui.getState().setCursor({ local: at, abscissa: scene ? abscissaAt(scene, at) : null });
    if (!scene) wantFrame();
  };

  const p = readBag(bag);
  const text = cursor && cursor.abscissa !== null ? formatCorrection(correctionPercent(readNodes(p), p.curve_type, cursor.abscissa)) : null;
  const style: CSSProperties = { position: "absolute", inset: 0, cursor: host.cursors.resolve("crosshair") };
  return h(
    "div",
    { ref, "data-testid": "bc-hover", style, onPointerMove, onPointerLeave: () => ui.getState().setCursor(null) },
    cursor && text
      ? h(
          "div",
          {
            "data-testid": "bc-hover-readout",
            style: {
              position: "absolute",
              left: cursor.local.x + 14,
              top: cursor.local.y + 14,
              padding: "1px 5px",
              borderRadius: 3,
              background: host.ui.tokens.surface1,
              color: host.ui.tokens.textPrimary,
              border: `1px solid ${host.ui.tokens.borderSubtle}`,
              boxShadow: host.ui.tokens.shadowOverlay,
              pointerEvents: "none",
              whiteSpace: "nowrap",
            },
          },
          h(host.ui.Text, { size: "xs" }, text),
        )
      : null,
  );
}

export function ToolOverlay(props: { rect: OverlayRect2 }): ReactElement | null {
  const mode = store()((s) => s.mode);
  if (mode === "pick") return h(PickTool, props);
  if (mode === "hover") return h(HoverTool, props);
  return null;
}

export const CANVAS_TOOL: CanvasTool = {
  overlay: ToolOverlay,
  zoomable: true,
  onEscape: () => store().getState().setMode(null),
};

/** Holds the canvas with the tool while one is on, and lets it go when it ends. Returns the unsubscribe. */
export function holdCanvasTool(): () => void {
  return store().subscribe((state, prev) => {
    if ((state.mode !== null) !== (prev.mode !== null)) api().develop.setCanvasTool(state.mode ? CANVAS_TOOL : null);
  });
}

/** Where the develop canvas is showing: Develop's own window, or a Develop window popped out of the main one. */
export const inDevelopWindow = (activeModule: string): boolean =>
  activeModule === "develop" || new URLSearchParams(window.location.search).get("detached") === "develop";

/** Mounted in the develop canvas's overlay slot: tells the tools where the frame sits, notes when the scene frame
 *  goes stale, and ends the tool when the canvas is no longer this one's: another extension's tool, leaving Develop,
 *  another photo or another display transform. It draws nothing. */
export function BaseCurveOverlay(): null {
  const host = api();
  const { useEffect, useRef } = host.react;
  const dev = host.stores.useDevelopStore;
  const overlay = host.develop.useDevelopOverlay();
  const activeModule = host.stores.useUIStore((s) => s.activeModule);
  const photoId = dev((s) => s.photoId);
  const pick = dev((s) => s.params.displayTransform);
  host.stores.usePipelineStore((s) => s.activeId);
  const params = dev((s) => s.params);
  const bag = dev((s) => s.paramBag);
  const mode = store()((s) => s.mode);
  const held = host.develop.useCanvasToolHeld();
  const seenKey = useRef<string | null>(null);
  const active = inDevelopWindow(activeModule) && photoId !== null && host.pipelines.effectiveId(pick) === BASE_CURVE_ID;

  useEffect(() => {
    store().getState().setView({ rect: overlay.rect, nonce: overlay.nonce, toScreen: overlay.toScreen, toImage: overlay.toImage });
  }, [overlay.rect, overlay.nonce, overlay.toScreen, overlay.toImage]);

  useEffect(() => {
    store().getState().reset();
    forgetScene();
  }, [photoId]);

  useEffect(() => {
    if (mode && (!held || !active)) store().getState().setMode(null);
  }, [mode, held, active]);

  // The canvas leaves with Develop: this overlay unmounts, and the tool goes with it.
  useEffect(
    () => () => {
      if (store().getState().mode) store().getState().setMode(null);
    },
    [],
  );

  // The tool's frame is the tool's: nothing is kept once it is off.
  useEffect(() => {
    if (!mode) forgetScene();
  }, [mode]);

  // The frame is the view's: a new view, or an edit upstream of the transform, makes it stale. This transform's
  // own params don't change it, and the key keeps them from counting.
  useEffect(() => {
    const key = keyNow(dev.getState());
    const first = seenKey.current === null;
    const changed = key !== seenKey.current;
    seenKey.current = key;
    if (changed && !first) markStale();
  }, [overlay.nonce, overlay.rect, params, bag]);

  return null;
}
