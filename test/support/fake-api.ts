// A stand-in Safelight API over real React and zustand, after Parametric Tone
// Mappers' test/support/fake-api.ts: the develop store holds params and a bag
// and records commits, dropping one that changes nothing as the core does; the
// ui kit and the Slider are plain DOM so Testing Library finds controls by
// their labels. It adds what the Base Curve panel reaches beyond that: the
// catalogue's photos (for the EXIF names), the embedded preview, the canvas
// tool and the overlay geometry, a scene capture and the Develop module.
// The Slider reproduces the core Slider's reset, value field and commit points
// but not its pointer drag (a mouse-up stands in for the end of one).

import * as React from "react";
import { create, type StoreApi } from "zustand";
import type {
  ButtonProps,
  CanvasTool,
  DevelopOverlayState,
  DevelopParams,
  FloatCaptureOptions,
  FloatFrame,
  PanelContribution,
  ParamScope,
  PipelineContribution,
  RowProps,
  SafelightAPI,
  SectionProps,
  SegmentedControlProps,
  SelectProps,
  SliderProps,
  SlotContribution,
  StackProps,
  ToggleProps,
} from "../../src/safelight";

const e = React.createElement;

const BUILT_IN_TRANSFORM = "core.pipeline";

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const definedKeys = (r: Record<string, unknown>): string[] => Object.keys(r).filter((k) => r[k] !== undefined);

// The core's sameEdit over the plain values a test stores: arrays and records by content, a key set to undefined as absent.
function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  }
  if (!isRecord(a) || !isRecord(b)) return false;
  const keys = definedKeys(a);
  return keys.length === definedKeys(b).length && keys.every((k) => same(a[k], b[k]));
}

export interface FakeDevelopState {
  photoId: string | null;
  params: DevelopParams;
  paramBag: Record<string, unknown>;
  previewParams: DevelopParams | null;
  previewParamBag: Record<string, unknown> | null;
  setParam(key: string, value: unknown): void;
  setDynParams(patch: Record<string, unknown>): void;
  commitEdit(label: string): Promise<void>;
}

const lookOf = (s: FakeDevelopState) => ({ params: s.params, paramBag: s.paramBag });

const ui = {
  Button: ({ variant: _v, size: _s, active, full: _f, children, ...rest }: ButtonProps) =>
    e("button", { type: "button", "aria-pressed": active, ...rest }, children),
  Select: ({ value, onChange, options, groups, ariaLabel, placeholder, disabled, title }: SelectProps) =>
    e(
      "select",
      { value, title, "aria-label": ariaLabel, disabled, onChange: (ev: React.ChangeEvent<HTMLSelectElement>) => onChange(ev.target.value) },
      e("option", { value: "" }, placeholder ?? ""),
      ...(options ?? []).map((o) => e("option", { key: o.value, value: o.value }, o.label)),
      ...(groups ?? []).map((g, i) =>
        e("optgroup", { key: i, label: g.title }, ...g.items.map((o) => e("option", { key: o.value, value: o.value }, o.label))),
      ),
    ),
  SegmentedControl: ({ value, onChange, options }: SegmentedControlProps) =>
    e(
      "div",
      { role: "group" },
      ...options.map((o) =>
        e("button", { key: o.value, type: "button", title: o.title, "aria-pressed": o.value === value, onClick: () => onChange(o.value) }, o.label),
      ),
    ),
  Toggle: ({ checked, onChange, label, ariaLabel }: ToggleProps) =>
    e(
      "label",
      null,
      e("input", {
        type: "checkbox",
        checked,
        "aria-label": ariaLabel ?? (typeof label === "string" ? label : undefined),
        onChange: (ev: React.ChangeEvent<HTMLInputElement>) => onChange(ev.target.checked),
      }),
      label,
    ),
  Field: ({ label, children }: { label?: React.ReactNode; children?: React.ReactNode }) => e("div", null, e("span", null, label), children),
  Row: ({ children }: RowProps) => e("div", null, children),
  Stack: ({ children }: StackProps) => e("div", null, children),
  Section: ({ title, right, children }: SectionProps) =>
    e("section", { "aria-label": typeof title === "string" ? title : undefined }, e("h3", null, title), right, children),
  tokens: {
    surface0: "var(--color-surface-0)",
    surface2: "var(--color-surface-2)",
    border: "var(--color-border)",
    textPrimary: "var(--color-text-primary)",
    textSecondary: "var(--color-text-secondary)",
    textMuted: "var(--color-text-muted)",
    accent: "var(--color-accent)",
  },
};

// Keys that move a focused range input's value (the core's VALUE_KEYS): a key-up commits after these only.
const VALUE_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);

const Slider = ({ label, value, onChange, onCommit, min = -100, max = 100, step = 1, defaultValue = 0 }: SliderProps) =>
  e(
    React.Fragment,
    null,
    e("input", {
      type: "range",
      "aria-label": label,
      value,
      min,
      max,
      step,
      onChange: (ev: React.ChangeEvent<HTMLInputElement>) => onChange(Number(ev.target.value)),
      onMouseUp: onCommit,
      onKeyUp: (ev: React.KeyboardEvent<HTMLInputElement>) => {
        if (VALUE_KEYS.has(ev.key)) onCommit?.();
      },
      onDoubleClick: () => {
        onChange(defaultValue);
        onCommit?.();
      },
    }),
    e("input", {
      type: "text",
      "aria-label": `${label} value`,
      value: value > 0 ? `+${value}` : String(value),
      onChange: (ev: React.ChangeEvent<HTMLInputElement>) => {
        const raw = ev.target.value;
        if (raw === "" || raw === "-" || raw === ".") return;
        const n = Number(raw);
        if (Number.isFinite(n)) onChange(n);
      },
      onBlur: () => onCommit?.(),
    }),
  );

interface FakePhotos {
  photos: { id: string; filename: string; exif: { cameraMake?: string; cameraModel?: string }; mimeType?: string }[];
}

export interface Rig {
  api: SafelightAPI;
  develop: StoreApi<FakeDevelopState>;
  /** The labels of the commits that recorded a step, oldest first. */
  commits: string[];
  captures: FloatCaptureOptions[];
  pipelines: PipelineContribution[];
  panels: PanelContribution[];
  slots: SlotContribution[];
  settings: Map<string, unknown>;
  /** The canvas tool the extension holds, or null; every change is recorded in `toolLog`. */
  tool(): CanvasTool | null;
  toolLog: (CanvasTool | null)[];
  /** The develop canvas's geometry, as useDevelopOverlay returns it. */
  overlay: StoreApi<DevelopOverlayState>;
  /** The catalogue's photos and the module showing, which the panel reads. */
  catalog: StoreApi<FakePhotos>;
  ui: StoreApi<{ activeModule: string }>;
  /** The photos the embedded preview was read for. */
  previewReads: string[];
  /** What api.ui.notify was given, as text. */
  notices: string[];
  /** The app's theme, whose id change the graph redraws for. */
  theme: StoreApi<{ activeId: string }>;
  /** How many times a component selected from the catalogue's photo list. */
  catalogSelects: { count: number };
  /** The Preferences default a photo without a pick follows. */
  defaultTransform: StoreApi<{ activeId: string }>;
}

export interface RigOptions {
  bag?: Record<string, unknown>;
  displayTransform?: string | null;
  processVersion?: number;
  exposure?: number;
  /** What captureFloatFrame resolves, a promise the test settles, `"missing"` to leave the method off the
   *  API, `"fails"` to reject, or a function called for each capture. */
  frame?: FloatFrame | null | Promise<FloatFrame | null> | (() => FloatFrame | null) | "missing" | "fails";
  /** The embedded preview: a blob, null for a photo without one, or `"missing"` to leave the method off the API. */
  preview?: Blob | null | "missing" | Promise<Blob | null>;
  exif?: { cameraMake?: string; cameraModel?: string };
  /** The open photo's file name; a RAW by default. */
  filename?: string;
  defaultTransform?: string;
  /** Leaves api.ui.notify off the API, as an older build has it. */
  notify?: "missing";
  /** The pointer mapping framePoint does; the identity by default. */
  framePoint?: (clientX: number, clientY: number) => { x: number; y: number };
}

export const RECT = { x: 0, y: 0, w: 400, h: 300 };

export function fakeApi(o: RigOptions = {}): Rig {
  const commits: string[] = [];
  const captures: FloatCaptureOptions[] = [];
  const pipelines: PipelineContribution[] = [];
  const panels: PanelContribution[] = [];
  const slots: SlotContribution[] = [];
  const settings = new Map<string, unknown>();
  const previewReads: string[] = [];
  const toolLog: (CanvasTool | null)[] = [];
  const params = { displayTransform: o.displayTransform ?? null, processVersion: o.processVersion ?? 2, exposure: o.exposure ?? 0 } as unknown as DevelopParams;
  const develop = create<FakeDevelopState>()((set, get) => ({
    photoId: "p1",
    params,
    paramBag: o.bag ?? {},
    previewParams: null,
    previewParamBag: null,
    setParam: (key, value) => set((s) => ({ params: { ...s.params, [key]: value } as DevelopParams })),
    setDynParams: (patch) => set((s) => ({ paramBag: { ...s.paramBag, ...patch } })),
    commitEdit: async (label) => {
      const now = lookOf(get());
      if (!get().photoId || same(now, committed)) return;
      committed = now;
      commits.push(label);
    },
  }));
  let committed = lookOf(develop.getState());
  const catalog = create<FakePhotos>()(() => ({
    photos: [{ id: "p1", filename: o.filename ?? "DSC_0001.NEF", exif: o.exif ?? { cameraMake: "NIKON CORPORATION", cameraModel: "NIKON D7200" }, mimeType: "image/x-nikon-nef" }],
  }));
  const notices: string[] = [];
  const theme = create<{ activeId: string }>()(() => ({ activeId: "dark" }));
  const catalogSelects = { count: 0 };
  const uiStore = create<{ activeModule: string }>()(() => ({ activeModule: "develop" }));
  const defaultTransform = create<{ activeId: string }>()(() => ({ activeId: o.defaultTransform ?? BUILT_IN_TRANSFORM }));
  const overlay = create<DevelopOverlayState>()(() => ({
    rect: RECT,
    imageRect: RECT,
    nonce: 1,
    toScreen: null,
    toImage: null,
    radiusToScreen: null,
    radiusToImage: null,
    region: null,
    imageAspect: 4 / 3,
    zoomScale: 1,
  }));
  const held = create<{ tool: CanvasTool | null }>()(() => ({ tool: null }));
  const registered = (id: string): boolean => id === BUILT_IN_TRANSFORM || pipelines.some((c) => c.id === id);
  const bagScope = (): ParamScope => ({
    maskId: null,
    getParam: (key) => develop.getState().paramBag[key],
    getParams: () => develop.getState().paramBag,
    setParams: (patch) => develop.getState().setDynParams(patch),
    commit: (label) => void develop.getState().commitEdit(label),
  });
  const frame = o.frame;
  const preview = o.preview;
  const partial = {
    version: 1,
    extensionId: "base-curve",
    react: React,
    registerPipeline: (c: PipelineContribution) => void pipelines.push(c),
    registerPanel: (c: PanelContribution) => void panels.push(c),
    registerSlot: (c: SlotContribution) => void slots.push(c),
    settings: {
      get: <T,>(key: string, fallback: T): T => (settings.has(key) ? (settings.get(key) as T) : fallback),
      set: (key: string, value: unknown) => void settings.set(key, value),
      onChange: () => () => undefined,
    },
    components: { Slider },
    ui: {
      ...ui,
      ...(o.notify === "missing"
        ? {}
        : {
            notify: (notice: string | { message: string }) => {
              notices.push(typeof notice === "string" ? notice : notice.message);
              return { update: () => undefined, close: () => undefined };
            },
          }),
    },
    cursors: { labels: {}, resolve: (token: string) => token },
    stores: { useDevelopStore: develop, usePipelineStore: defaultTransform, useCatalogStore: Object.assign(
        (selector: (s: FakePhotos) => unknown) => {
          catalogSelects.count++;
          return catalog(selector);
        },
        catalog,
      ),
      useUIStore: uiStore,
      useThemeStore: theme,
      create,
    },
    catalog: {
      useActivePhoto: () => {
        const id = develop((s) => s.photoId);
        return catalog((s) => s.photos.find((p) => p.id === id));
      },
      ...(preview === "missing"
        ? {}
        : {
            embeddedPreview: async (photoId: string) => {
              previewReads.push(photoId);
              return preview ?? null;
            },
          }),
    },
    develop: {
      // Subscribed to the bag and renewed with it, as the core's scope is, so a write re-renders the component.
      useParamScope: () => {
        const bag = develop((s) => s.paramBag);
        return React.useMemo(bagScope, [bag]);
      },
      useDevelopOverlay: () => overlay((s) => s),
      framePoint: (_el: Element, clientX: number, clientY: number) => (o.framePoint ? o.framePoint(clientX, clientY) : { x: clientX, y: clientY }),
      setCanvasTool: (tool: CanvasTool | null) => {
        toolLog.push(tool);
        held.setState({ tool });
      },
      useCanvasToolHeld: () => held((s) => s.tool !== null),
      ...(frame === "missing"
        ? {}
        : {
            captureFloatFrame: async (_params: DevelopParams, opts?: FloatCaptureOptions) => {
              captures.push(opts ?? {});
              if (frame === "fails") throw new Error("the capture failed");
              if (typeof frame === "function") return frame();
              return frame ?? null;
            },
          }),
    },
    pipelines: {
      effectiveId: (pick: string | null) => {
        const fallback = defaultTransform.getState().activeId;
        if (pick && registered(pick)) return pick;
        return registered(fallback) ? fallback : BUILT_IN_TRANSFORM;
      },
      paramKeys: (id: string) => (pipelines.find((c) => c.id === id)?.params ?? []).map((u) => `${id}.${u.key}`),
    },
  };
  // The test rig implements the members the extension reaches; the rest of the API is the core's.
  const api = partial as unknown as SafelightAPI;
  return {
    api,
    develop,
    commits,
    captures,
    pipelines,
    panels,
    slots,
    settings,
    tool: () => held.getState().tool,
    toolLog,
    overlay,
    catalog,
    ui: uiStore,
    previewReads,
    notices,
    theme,
    catalogSelects,
    defaultTransform,
  };
}

/** A FloatFrame of w×h pixels from an RGB function, alpha 1, in linear Rec.2020 at the scene point. */
export function frameOf(w: number, h: number, rgb: (x: number, y: number) => [number, number, number]): FloatFrame {
  const data = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([...rgb(x, y), 1], (y * w + x) * 4);
  return { data, width: w, height: h, space: { encoding: "linear", primaries: "rec2020" }, point: "scene" };
}
