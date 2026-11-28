// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// Session state the panel, the graph and the canvas tools share: which node
// is selected, the picked luminance, the on-image tool, the pointer's reading
// on the image and the view's geometry. Built on the host's zustand `create`
// so components subscribe as core's do. None of it is saved with a photo.

import type { StoreApi, UseBoundStore } from "zustand";
import { api } from "../runtime";
import type { OverlayPoint, OverlayRect } from "../safelight";

export type CanvasMode = "pick" | "hover";

export interface HoverCursor {
  /** The pointer in the overlay's layout px. */
  readonly local: { readonly x: number; readonly y: number };
  /** The curve's input under it, 0 to 1; null where there is no frame yet or the pointer is off it. */
  readonly abscissa: number | null;
}

/** The picked point or area as positions in the image (source UV), so it survives a zoom or a pan. */
export interface PickArea {
  readonly from: OverlayPoint;
  readonly to: OverlayPoint;
}

/** The view's geometry as the overlay reports it: where the frame sits, and the maps between the canvas and the image. */
export interface ViewGeometry {
  rect: OverlayRect | null;
  nonce: number;
  toScreen?: ((u: number, v: number) => OverlayPoint) | null;
  toImage?: ((x: number, y: number) => OverlayPoint) | null;
}

export interface UiState {
  /** The graph's selected node: its index, -1 for none, -2 right after one was deleted (L3140). */
  selected: number;
  lastSelected: number;
  slidersVisible: boolean;
  /** The graph's log scale, 0 to 40 (L3693-3698). */
  graphScale: number;
  /** The picked luminance, in the working space, or null. Held only while the picker is on. */
  picked: number | null;
  /** What was picked, in the image, to measure again when the frame is captured again. */
  pickArea: PickArea | null;
  /** The on-image tool the panel's buttons have on. */
  mode: CanvasMode | null;
  cursor: HoverCursor | null;
  /** Where the frame's pixels sit on the canvas, and the view geometry's nonce. */
  view: ViewGeometry;
  setSelected(i: number): void;
  setSlidersVisible(on: boolean): void;
  setGraphScale(scale: number): void;
  setPicked(luminance: number | null, area?: PickArea | null): void;
  setMode(mode: CanvasMode | null): void;
  setCursor(cursor: HoverCursor | null): void;
  setView(view: ViewGeometry): void;
  /** A new photo: nothing is selected or picked and no tool is on. */
  reset(): void;
}

let current: UseBoundStore<StoreApi<UiState>> | null = null;

export function initStore(): void {
  current = api().stores.create<UiState>((set) => ({
    selected: -1,
    lastSelected: -1,
    slidersVisible: false,
    graphScale: 0,
    picked: null,
    pickArea: null,
    mode: null,
    cursor: null,
    view: { rect: null, nonce: 0 },
    setSelected: (i) => set((s) => (i >= 0 ? { selected: i, lastSelected: i } : { selected: i, lastSelected: s.selected >= 0 ? s.selected : s.lastSelected })),
    setSlidersVisible: (slidersVisible) => set({ slidersVisible }),
    setGraphScale: (graphScale) => set({ graphScale }),
    setPicked: (picked, pickArea = null) => set({ picked, pickArea }),
    // The picker's marker is the picker's: it goes with the tool.
    setMode: (mode) => set(mode === "pick" ? { mode, cursor: null } : { mode, cursor: null, picked: null, pickArea: null }),
    setCursor: (cursor) => set({ cursor }),
    setView: (view) => set({ view }),
    reset: () => set({ selected: -1, lastSelected: -1, picked: null, pickArea: null, mode: null, cursor: null }),
  }));
}

export const hasStore = (): boolean => current !== null;

export function store(): UseBoundStore<StoreApi<UiState>> {
  if (!current) throw new Error("[base-curve] store() called before activate()");
  return current;
}
