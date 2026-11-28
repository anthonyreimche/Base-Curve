// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// The scene-linear frame the picker and the scroll-on-image read: the colour
// the transform receives, captured in linear Rec.2020 (its working space) and
// kept while nothing upstream of the transform changes, so the curve's own
// edits never ask for a new one. Pointer positions map into the frame's
// window, which is the visible part of the image when it is zoomed.

import { BASE_CURVE_ID } from "../transform";
import type { DevelopState, FloatFrame, OverlayRect } from "../safelight";

export interface SceneFrame {
  readonly frame: FloatFrame;
  /** Where the frame's pixels sit on the canvas, in layout px, when it was captured. */
  readonly rect: OverlayRect;
  /** The view geometry's nonce when it was captured. */
  readonly nonce: number;
}

/** JSON with every object's keys sorted: equal content gives equal text, whatever order it was built in. */
function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v !== null && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}

/** What the scene frame depends on: the photo, the core params the render is drawn from, the other stages'
 *  bag and the view's geometry. The display transform's pick and this transform's own keys (and the values
 *  derived from them) are left out: the frame is what they receive. */
export function sceneKey(state: DevelopState, nonce: number): string {
  const params = { ...(state.previewParams ?? state.params), displayTransform: null };
  const bag: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(state.previewParamBag ?? state.paramBag)) {
    if (!key.startsWith(BASE_CURVE_ID)) bag[key] = value;
  }
  return stableStringify([state.photoId, params, bag, nonce]);
}

export interface SceneCache {
  /** The held frame, if it was captured for `key`. */
  peek(key: string): SceneFrame | null;
  /** The frame for `key`: the held one, the capture already running for it, or a new capture. Null where the
   *  capture gives none. A capture that gave none or failed is remembered for its key, so asking again answers
   *  null at once; the key changing (the frame being stale) or `retry` asks the capture again. */
  ensure(key: string, rect: OverlayRect, nonce: number, capture: () => Promise<FloatFrame | null>, retry?: boolean): Promise<SceneFrame | null>;
  clear(): void;
}

export function createSceneCache(): SceneCache {
  let held: { key: string; value: SceneFrame } | null = null;
  let running: { key: string; promise: Promise<SceneFrame | null> } | null = null;
  let failed: string | null = null;
  return {
    peek: (key) => (held?.key === key ? held.value : null),
    ensure(key, rect, nonce, capture, retry = false) {
      if (held?.key === key) return Promise.resolve(held.value);
      if (running?.key === key) return running.promise;
      if (failed === key && !retry) return Promise.resolve(null);
      failed = null;
      const promise = capture()
        .then((frame): SceneFrame | null => {
          if (!frame) {
            failed = key;
            return null;
          }
          const value = { frame, rect, nonce };
          held = { key, value };
          return value;
        })
        .catch((error: unknown) => {
          failed = key;
          throw error;
        })
        .finally(() => {
          if (running?.promise === promise) running = null;
        });
      running = { key, promise };
      return promise;
    },
    clear() {
      held = null;
      running = null;
      failed = null;
    },
  };
}

/** A point in the canvas's layout px as a position in the frame's window, 0 to 1. Null outside the window,
 *  unless `clamp` holds it to the edge (the far corner of a dragged box). */
export function windowUv(point: { x: number; y: number }, rect: OverlayRect, clamp = false): { u: number; v: number } | null {
  if (rect.w <= 0 || rect.h <= 0) return null;
  const u = (point.x - rect.x) / rect.w;
  const v = (point.y - rect.y) / rect.h;
  if (clamp) return { u: Math.min(1, Math.max(0, u)), v: Math.min(1, Math.max(0, v)) };
  return u < 0 || u > 1 || v < 0 || v > 1 ? null : { u, v };
}

export type Rgb = readonly [number, number, number];

/** The mean colour of the frame's pixels under the box from (u0, v0) to (u1, v1): one pixel for a point. */
export function meanColour(frame: FloatFrame, u0: number, v0: number, u1: number, v1: number): Rgb {
  const { width: w, height: h, data } = frame;
  const x0 = Math.min(w - 1, Math.max(0, Math.floor(Math.min(u0, u1) * w)));
  const y0 = Math.min(h - 1, Math.max(0, Math.floor(Math.min(v0, v1) * h)));
  const x1 = Math.min(w - 1, Math.max(x0, Math.ceil(Math.max(u0, u1) * w) - 1));
  const y1 = Math.min(h - 1, Math.max(y0, Math.ceil(Math.max(v0, v1) * h) - 1));
  let r = 0;
  let g = 0;
  let b = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const o = (y * w + x) * 4;
      r += data[o];
      g += data[o + 1];
      b += data[o + 2];
    }
  }
  const n = (x1 - x0 + 1) * (y1 - y0 + 1);
  return [r / n, g / n, b / n];
}

/** 0.2126 R + 0.7152 G + 0.0722 B on the working colour, whatever the module's norm or colour space is
 *  (the picker's marker and the hover's abscissa, L3036-3053 and L3904-3952). */
export const rec709Luminance = ([r, g, b]: Rgb): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** The curve's input under the pointer: that luminance held to 0..1. */
export const hoverAbscissa = (rgb: Rgb): number => Math.min(1, Math.max(0, rec709Luminance(rgb)));
