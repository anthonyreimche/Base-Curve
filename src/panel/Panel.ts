// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.

// The Base Curve panel: the settings of the transform the open photo renders
// with, or a way to switch to it when the photo renders with another. The
// order is basecurve.c's gui_init (L4041-4419) except where a menu's label
// would head sliders that aren't its own: the method's sliders sit under
// Workflow mode, only the look opacity under Colour look, only Shift and Bias
// under Fusion, and Graph scale under the graph. Sliders write live and
// commit on release; a menu, a button or a preset is one step.

import type { ReactElement, ReactNode } from "react";
import { BASE_CURVE_ID } from "../transform";
import type { CatalogPhoto } from "../safelight";
import { api, h } from "../runtime";
import { autoCurveParams, decodePreview, histogramFromRgba } from "./auto";
import {
  BUTTON_TIPS,
  DEFAULT_METHOD_TIP,
  FUSION_SCENE_TIP,
  FUSION_SELECT,
  GAMUT_TIP,
  GRAPH_SCALE,
  GRAPH_SCALE_TIP,
  LOOK_SELECT,
  NODE_TIPS,
  PRESERVE_SELECT,
  SLIDERS,
  SPACE_SELECT,
  WORKFLOW_SELECT,
  displayOf,
  storedOf,
  type SelectSpec,
  type SliderKey,
} from "./controls";
import { CurveGraph } from "./Graph";
import { middleNode, setNode } from "./graph-model";
import {
  DEFAULT_METHODS,
  DEFAULT_METHOD_KEY,
  FALLBACK_METHOD,
  changedBag,
  couple,
  isDefaultMethod,
  methodDefaults,
  readBag,
  sliderReset,
  toBag,
  visibility,
  type DefaultMethod,
  type Patch,
} from "./model";
import { historyLabel } from "./history";
import { nodeDetail, nodeFields, nodesDetail, readNodes } from "./nodes";
import { WORKFLOW_MODES, sentence } from "../params";
import { CAMERA_PRESETS, MAKER_PRESETS, presetLabel, presetListed, presetParams, type CameraNames, type PresetRow } from "./presets";
import { store } from "./store";

export const PANEL_TITLE = "Base Curve";
export const INACTIVE_HINT = "This photo uses another display transform. Switch to Base Curve to edit its settings here.";
export const OLDER_PROCESSING =
  "This photo uses the older processing, so Safelight's own highlight shoulder still runs before the transform. Use Update processing in Develop's status bar to give the transform the full range.";
export const SCENE_UNSUPPORTED = "This version of Safelight can't measure the scene before the display transform.";
export const GAMUT_SECTION = "Gamut and options";
/** The automatic-curve buttons' labels, which are their history labels too. */
const AUTO_LABELS = { auto: "Auto curve", bright: "Bright scene" } as const;
const GAMUT_OPEN_KEY = "gamutOpen";
/** Core panels lay their content out 12 px in from the panel's edges (px-3 py-3). */
const INSET = { padding: 12 } as const;

const decimals = (step: number): number => (String(step).split(".")[1] ?? "").length;

/** A value as its slider shows it: snapped to the step, as the core Slider prints the value it is given. Display
 *  only; the stored value keeps its precision. */
const shown = (value: number, step: number): number => Number((Math.round(value / step) * step).toFixed(decimals(step)));

/** The open photo's catalogue record, from the core's own accessor (a selector keyed on the open photo, so a
 *  write to any other photo leaves the panel alone). */
const useOpenPhoto = (): CatalogPhoto | undefined => api().catalog.useActivePhoto();

/** The photo's EXIF maker and model, as the presets match them. */
function useCamera(photo: CatalogPhoto | undefined): CameraNames {
  const host = api();
  const exif = photo?.exif;
  const maker = exif?.cameraMake ?? "";
  const model = exif?.cameraModel ?? "";
  return host.react.useMemo(() => ({ maker, model }), [maker, model]);
}

function cameraNow(): CameraNames {
  const host = api();
  const photoId = host.stores.useDevelopStore.getState().photoId;
  const exif = host.stores.useCatalogStore.getState().photos.find((p) => p.id === photoId)?.exif;
  return { maker: exif?.cameraMake ?? "", model: exif?.cameraModel ?? "" };
}

function defaultMethod(): DefaultMethod {
  const stored = api().settings.get<unknown>(DEFAULT_METHOD_KEY, FALLBACK_METHOD);
  return isDefaultMethod(stored) ? stored : FALLBACK_METHOD;
}

/** The workflow method the open photo is on, in the menu's words, once its params are written. */
const methodName = (): string => sentence(WORKFLOW_MODES[readBag(api().stores.useDevelopStore.getState().paramBag).workflow_mode]);

/** "Use Base Curve": the photo takes this transform, with the values of the default method, as one step. */
function choose(): void {
  const dev = api().stores.useDevelopStore.getState();
  dev.setParam("displayTransform", BASE_CURVE_ID);
  dev.setDynParams(changedBag(dev.paramBag, methodDefaults(defaultMethod(), cameraNow())));
  void dev.commitEdit("Display transform", { detail: methodName() });
}

/** Resets the open photo's transform to the default method's values (PanelContribution.onReset). */
export function resetActive(): void {
  const host = api();
  const dev = host.stores.useDevelopStore.getState();
  if (host.pipelines.effectiveId(dev.params.displayTransform) !== BASE_CURVE_ID) return;
  dev.setDynParams(changedBag(dev.paramBag, methodDefaults(defaultMethod(), cameraNow())));
  store().getState().setSelected(-1);
  void dev.commitEdit(`Reset ${PANEL_TITLE}`, { detail: methodName() });
}

function Inactive(): ReactElement {
  const ui = api().ui;
  const t = api().i18n.useT();
  return h(ui.Row, { gap: 6, wrap: true, style: INSET }, h(ui.Button, { onClick: choose, title: t(INACTIVE_HINT) }, t("Use Base Curve")));
}

export function BaseCurvePanel(): ReactElement {
  const host = api();
  const { useDevelopStore, usePipelineStore } = host.stores;
  const pick = useDevelopStore((s) => s.params.displayTransform);
  const processVersion = useDevelopStore((s) => s.params.processVersion);
  const photoId = useDevelopStore((s) => s.photoId);
  // A photo without a pick follows the Preferences default, so a change of it draws again.
  usePipelineStore((s) => s.activeId);
  if (host.pipelines.effectiveId(pick) !== BASE_CURVE_ID) return h(Inactive, null);
  // Keyed per photo, so another one starts with no message, no gesture and its own preview.
  return h(Body, { key: photoId, processVersion });
}

const hasPreviewApi = (): boolean => typeof api().catalog?.embeddedPreview === "function";

/** The file types Safelight reads as RAW, the ones that carry an embedded preview. */
const RAW_EXTENSIONS: ReadonlySet<string> = new Set(
  ".nef .cr2 .cr3 .arw .arq .dng .orf .raf .pef .srw .rw2 .iiq .3fr .nrw .kdc .mos .mrw .erf .sr2 .x3f .srf .dcr .rwl .fff .gpr .mef .crw .raw .mdc".split(" "),
);
export const isRawName = (filename: string): boolean => RAW_EXTENSIONS.has(filename.slice(filename.lastIndexOf(".")).toLowerCase());

export const NO_PREVIEW_NOTICE = "Couldn't read this photo's embedded preview, so the curve is unchanged.";

/** Tells the person where the host can show a notice (Safelight 3.2.8 and later); older builds stay quiet. */
function tell(message: string): void {
  const ui = api().ui;
  if (typeof ui.notify === "function") ui.notify({ message: api().i18n.t(message), tone: "warning" });
}

function Body({ processVersion }: { processVersion: number | undefined }): ReactElement {
  const host = api();
  const { useEffect, useRef, useState } = host.react;
  const kit = host.ui;
  const t = host.i18n.useT();
  const dev = host.stores.useDevelopStore;
  const scope = host.develop.useParamScope();
  const ui = store();
  const slidersVisible = ui((s) => s.slidersVisible);
  const mode = ui((s) => s.mode);
  const selected = ui((s) => s.selected);
  const lastSelected = ui((s) => s.lastSelected);
  const graphScale = ui((s) => s.graphScale);
  const photo = useOpenPhoto();
  const camera = useCamera(photo);
  // The collapsible's state lives in settings; this re-renders when it, or the default method, changes.
  const [, bump] = useState(0);
  const p = readBag(scope.getParams());
  const v = visibility(p);
  const lookPicked = useRef(p.color_look !== 0);
  const canMeasure = typeof host.develop.captureFloatFrame === "function";

  // Closing or collapsing the panel with an on-image tool on ends the tool.
  useEffect(
    () => () => {
      if (store().getState().mode) store().getState().setMode(null);
    },
    [],
  );

  const read = () => readBag(scope.getParams());
  /** A menu, a button or a preset: written and committed at once, coupled from the params as they are. */
  const put = (patch: Patch, label: string, detail: string, coupled = true) => {
    const c = coupled ? couple(read(), patch, lookPicked.current) : { patch, lookPicked: lookPicked.current };
    lookPicked.current = c.lookPicked;
    scope.setParams(changedBag(scope.getParams(), c.patch));
    scope.commit(historyLabel(label), { detail });
  };

  const runAuto = async (highKey: boolean) => {
    const open = dev.getState().photoId;
    if (!open) return;
    const stillOpen = () => {
      const now = dev.getState();
      return now.photoId === open && host.pipelines.effectiveId(now.params.displayTransform) === BASE_CURVE_ID;
    };
    // The file is read here, on the click, and not when the panel opens.
    let rgba: Awaited<ReturnType<typeof decodePreview>> = null;
    try {
      const preview = await host.catalog.embeddedPreview(open);
      rgba = preview ? await decodePreview(preview) : null;
    } catch {
      rgba = null;
    }
    if (!stillOpen()) return;
    if (!rgba) return tell(NO_PREVIEW_NOTICE);
    const now = dev.getState();
    now.setDynParams(changedBag(now.paramBag, autoCurveParams(histogramFromRgba(rgba.data), readBag(now.paramBag).workflow_mode === 0, highKey)));
    ui.getState().setSelected(-1);
    void now.commitEdit(historyLabel(highKey ? AUTO_LABELS.bright : AUTO_LABELS.auto), { detail: nodesDetail(readBag(dev.getState().paramBag)) });
  };

  const slider = (key: SliderKey): ReactNode => {
    const spec = SLIDERS[key];
    const value = shown(displayOf(spec, p[key]), spec.step);
    return h(host.components.Slider, {
      key,
      label: t(spec.short),
      title: t(spec.unit ? "{name}, in percent. {tip}" : "{name}. {tip}", { name: t(spec.label), tip: t(spec.tip) }),
      value,
      // A stored value past the soft range widens the slider to it, so it isn't pulled back.
      min: Math.min(spec.min, value),
      max: Math.max(spec.max, value),
      step: spec.step,
      defaultValue: displayOf(spec, sliderReset(key, p)),
      onChange: (shownValue: number) => scope.setParams(toBag({ [key]: storedOf(spec, shownValue) })),
      // Undo's step names are stored with the edit, so they stay English.
      onCommit: () => scope.commit(historyLabel(spec.short)),
    });
  };

  const choice = (spec: SelectSpec, value: number, tip = spec.tip): ReactNode =>
    h(
      kit.Field,
      { key: spec.key, label: t(spec.label) },
      h(kit.Select, {
        ariaLabel: t(spec.label),
        title: t(tip),
        value: String(value),
        // The colour spaces are names.
        options: spec.options.map((label, i) => ({ value: String(i), label: spec === SPACE_SELECT ? label : t(label) })),
        onChange: (s: string) => put({ [spec.key]: Number(s) }, spec.label, spec.options[Number(s)]),
      }),
    );

  const listed = (rows: readonly PresetRow[]) => rows.filter((r) => presetListed(r, camera.maker, camera.model));
  /** A maker preset's name in the language in use; a camera's is its model's name. */
  const makerLabel = (r: PresetRow): string => {
    const label = presetLabel(r);
    const like = /^(.+) like( alternate)?$/.exec(label);
    return like ? t(like[2] ? "{maker} like alternate" : "{maker} like", { maker: like[1] }) : t(label);
  };
  const presetMenu = (): ReactNode => {
    const item = (kind: string, r: PresetRow, label: string) => ({ value: `${kind}:${r.name}`, label });
    const cameras = listed(CAMERA_PRESETS);
    return h(kit.Select, {
      key: "presets",
      ariaLabel: t("Presets"),
      placeholder: t("Presets"),
      value: "",
      groups: [
        ...(cameras.length ? [{ title: t("Camera"), items: cameras.map((r) => item("camera", r, presetLabel(r))) }] : []),
        { title: t("Maker"), items: MAKER_PRESETS.map((r) => item("maker", r, makerLabel(r))) },
      ],
      onChange: (id: string) => {
        const row = [...CAMERA_PRESETS.map((r) => ["camera", r] as const), ...MAKER_PRESETS.map((r) => ["maker", r] as const)].find(
          ([kind, r]) => `${kind}:${r.name}` === id,
        )?.[1];
        if (!row) return;
        lookPicked.current = false;
        put(presetParams(row), `Preset: ${presetLabel(row)}`, `${row.nodes.length} nodes`, false);
      },
    });
  };

  // Known without reading the file: the API is there and the photo is a RAW.
  const previewApi = hasPreviewApi();
  const autoDisabled = !previewApi || !(photo && isRawName(photo.filename));
  const autoTip = (tip: string) => t(!previewApi ? BUTTON_TIPS.noApi : autoDisabled ? BUTTON_TIPS.noPreview : tip);
  const toggleTool = (m: "pick" | "hover") => ui.getState().setMode(mode === m ? null : m);
  const tools = h(
    kit.Row,
    { key: "tools", gap: 4, wrap: true },
    h(kit.Button, { size: "sm", disabled: autoDisabled, title: autoTip(BUTTON_TIPS.auto), onClick: () => void runAuto(false) }, t(AUTO_LABELS.auto)),
    h(kit.Button, { size: "sm", disabled: autoDisabled, title: autoTip(BUTTON_TIPS.bright), onClick: () => void runAuto(true) }, t(AUTO_LABELS.bright)),
    h(
      kit.Button,
      { size: "sm", active: mode === "pick", disabled: !canMeasure, title: t(canMeasure ? BUTTON_TIPS.pick : SCENE_UNSUPPORTED), onClick: () => toggleTool("pick") },
      t("Pick luminance"),
    ),
    h(
      kit.Button,
      { size: "sm", active: mode === "hover", disabled: !canMeasure, title: t(canMeasure ? BUTTON_TIPS.hover : SCENE_UNSUPPORTED), onClick: () => toggleTool("hover") },
      t("Adjust on image"),
    ),
    h(kit.Button, { size: "sm", active: slidersVisible, title: t(BUTTON_TIPS.nodes), onClick: () => ui.getState().setSlidersVisible(!slidersVisible) }, t("Node sliders")),
  );

  const nodeSliders = (): ReactNode => {
    const nodes = readNodes(p);
    if (!slidersVisible || nodes.length === 0) return null;
    const first = selected >= 0 ? selected : lastSelected >= 0 ? lastSelected : middleNode(nodes.length);
    const k = Math.min(first, nodes.length - 1);
    const axis = (a: "x" | "y", label: string) =>
      h(host.components.Slider, {
        key: a,
        label: t(label),
        title: t("{name}, in percent. {tip}", { name: t(label), tip: t(NODE_TIPS[a]) }),
        value: shown(nodes[k][a === "x" ? 0 : 1] * 100, 0.1),
        min: 0,
        max: 100,
        step: 0.1,
        defaultValue: 50,
        onChange: (shownValue: number) => {
          scope.setParams(changedBag(scope.getParams(), nodeFields(setNode(readNodes(read()), k, a, shownValue / 100).nodes)));
          ui.getState().setSelected(k);
        },
        onCommit: () => scope.commit(historyLabel(label), { detail: nodeDetail(readBag(scope.getParams()), k, a) }),
      });
    return h(kit.Stack, { key: "node-sliders", gap: 2 }, axis("x", "Node x"), axis("y", "Node y"));
  };

  const group = (key: string, items: ReactNode[]): ReactNode => {
    const shownItems = items.filter(Boolean);
    return shownItems.length ? h(kit.Stack, { key, gap: 2 }, ...shownItems) : null;
  };

  const methodMenu = (): ReactNode =>
    h(
      kit.Field,
      { key: "default-method", label: t("Default method") },
      h(kit.Select, {
        ariaLabel: t("Default method"),
        title: t(DEFAULT_METHOD_TIP),
        value: defaultMethod(),
        options: DEFAULT_METHODS.map((m) => ({ value: m.value, label: t(m.label) })),
        onChange: (s: string) => {
          host.settings.set(DEFAULT_METHOD_KEY, s);
          bump((n) => n + 1);
        },
      }),
    );

  const gamutOpen = host.settings.get(GAMUT_OPEN_KEY, false);
  const gamut = h(
    kit.Section,
    {
      key: "gamut",
      title: t(GAMUT_SECTION),
      right: h(
        kit.Button,
        {
          variant: "ghost",
          size: "sm",
          title: t(GAMUT_TIP),
          "aria-label": t(gamutOpen ? "Hide gamut and options" : "Show gamut and options"),
          onClick: () => {
            host.settings.set(GAMUT_OPEN_KEY, !gamutOpen);
            bump((n) => n + 1);
          },
        },
        t(gamutOpen ? "Hide" : "Show"),
      ),
    },
    gamutOpen
      ? h(
          kit.Stack,
          { gap: 6 },
          ...(v.gamut
            ? [
                group("gamut-sliders", [
                  slider("gamut_strength"),
                  slider("purity_boost"),
                  slider("gamut_threshold_c"),
                  slider("gamut_threshold_m"),
                  slider("gamut_threshold_y"),
                  slider("gamut_limit_c"),
                  slider("gamut_limit_m"),
                  slider("gamut_limit_y"),
                ]),
                choice(SPACE_SELECT, p.color_space),
              ]
            : []),
          methodMenu(),
        )
      : null,
  );

  const fusionTip = p.workflow_mode >= 1 ? FUSION_SCENE_TIP : FUSION_SELECT.tip;
  return h(
    kit.Stack,
    { gap: 6, style: INSET },
    (processVersion ?? 1) < 2 ? h("span", { key: "older", title: t(OLDER_PROCESSING) }, h(kit.Badge, null, t("Older processing"))) : null,
    presetMenu(),
    h(CurveGraph, { camera }),
    h(host.components.Slider, {
      key: "scale",
      label: t("Graph scale"),
      title: t(GRAPH_SCALE_TIP),
      value: shown(graphScale, GRAPH_SCALE.step),
      min: GRAPH_SCALE.min,
      max: GRAPH_SCALE.max,
      step: GRAPH_SCALE.step,
      defaultValue: 0,
      onChange: (s: number) => ui.getState().setGraphScale(s),
    }),
    tools,
    nodeSliders(),
    v.preserveColours ? choice(PRESERVE_SELECT, p.preserve_colors) : null,
    choice(WORKFLOW_SELECT, p.workflow_mode),
    group("method-sliders", [
      v.highlightGain ? slider("highlight_gain") : null,
      v.shadowLift ? slider("shadow_lift") : null,
      v.contrast ? slider("contrast_brilliance_power") : null,
      v.saturation ? slider("saturation_boost") : null,
      v.saturation ? slider("ucs_saturation_balance") : null,
      v.highlightCorr ? slider("highlight_corr") : null,
      v.rolloff ? slider("use_rolloff") : null,
    ]),
    choice(LOOK_SELECT, p.color_look),
    group("look-sliders", [v.lookOpacity ? slider("look_opacity") : null]),
    choice(FUSION_SELECT, p.exposure_fusion, fusionTip),
    group("fusion-sliders", [v.fusionDetail ? slider("exposure_stops") : null, v.fusionDetail ? slider("exposure_bias") : null]),
    gamut,
  );
}
