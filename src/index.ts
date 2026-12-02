// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.
//
// Christian Bouhon's libre-dt-lab base curve as a display transform. The core
// runs its derive on the main thread and binds the results; its GLSL is
// per-pixel, with exposure fusion as its pre-pass. The "Base Curve" panel
// registers beside it here, after the transform, as Parametric Tone Mappers'
// does, with the overlay that carries its on-image tools.

import { BaseCurveOverlay, forgetScene, holdCanvasTool } from "./panel/Overlay";
import { BaseCurvePanel, PANEL_TITLE, resetActive } from "./panel/Panel";
import { fusionHook } from "./fusion/hook";
import { hasStore, initStore, store } from "./panel/store";
import { initRuntime } from "./runtime";
import type { SafelightAPI } from "./safelight";
import { baseCurveTransform } from "./transform";

const PANEL_ID = "base-curve.panel";
const OVERLAY_ID = "base-curve.overlay";

let releaseTool: (() => void) | null = null;

export function activate(host: SafelightAPI): void {
  initRuntime(host);
  host.registerPipeline(baseCurveTransform(fusionHook()));
  initStore();
  host.registerPanel({
    id: PANEL_ID,
    title: PANEL_TITLE,
    component: BaseCurvePanel,
    defaultDock: { module: "develop", direction: "right", order: 4, width: 268 },
    modules: ["develop"],
    onReset: resetActive,
  });
  host.registerSlot({ id: OVERLAY_ID, slot: "develop-canvas-overlay", component: BaseCurveOverlay, order: 56 });
  releaseTool?.();
  releaseTool = holdCanvasTool();
}

/** The host sweeps a deactivated extension's transform, panel and slot itself. */
export function deactivate(): void {
  // The tool ends first, while its subscription is still there to give the canvas back. A failed activate may
  // have left no store.
  if (hasStore()) store().getState().setMode(null);
  releaseTool?.();
  releaseTool = null;
  forgetScene();
}
