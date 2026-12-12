// @vitest-environment jsdom
/// <reference types="node" />
// Base Curve in the interface's language (Safelight 3.2.11, #326). Its text is
// keyed by the English: the panel and its graph read it through api.i18n, and
// what it registers (the panel's title, the display transform's name and
// description) Safelight translates under the same keys. Every locale file
// translates every key the extension shows; Undo's step names and their
// details stay English, because they are saved with the edit, and the camera
// presets keep their cameras' names.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import manifest from "../safelight.json";
import { activate } from "../src/index";
import { NO_PREVIEW_NOTICE } from "../src/panel/Panel";
import { toBag } from "../src/panel/model";
import { store } from "../src/panel/store";
import { BASE_CURVE_ID } from "../src/transform";
import { fakeApi, frameOf, type Rig, type RigOptions } from "./support/fake-api";

const LOCALES = join(dirname(fileURLToPath(import.meta.url)), "..", "locales");
const locale = (code: string): Record<string, string> =>
  JSON.parse(readFileSync(join(LOCALES, `${code}.json`), "utf8"));
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

const NIKON = { cameraMake: "NIKON CORPORATION", cameraModel: "NIKON D750" };
const FRAME = frameOf(2, 2, () => [0.2, 0.2, 0.2]);

beforeEach(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
});
afterEach(cleanup);

function mount(o: RigOptions = {}, settings: Record<string, unknown> = {}, nodeSliders = false): Rig {
  const rig = fakeApi({ displayTransform: BASE_CURVE_ID, frame: FRAME, preview: new Blob(["jpeg"]), exif: NIKON, ...o });
  for (const [key, value] of Object.entries(settings)) rig.settings.set(key, value);
  activate(rig.api);
  if (nodeSliders) store().getState().setSlidersVisible(true);
  render(React.createElement(rig.panels[0].component));
  return rig;
}

/** Every key Base Curve shows: what it registers, and what its panel asks for
 *  on another transform, in each workflow mode with every menu's sliders
 *  showing, with the gamut section open and shut, on a build or a photo the
 *  on-image tools can't serve, and when the automatic curve finds no preview. */
async function shownKeys(): Promise<Set<string>> {
  const keys = new Set<string>([manifest.name]);
  const rigs: Rig[] = [];
  const first = mount({ displayTransform: "rendering.aces" });
  rigs.push(first);
  for (const p of first.panels) keys.add(p.title);
  for (const c of first.pipelines) {
    keys.add(c.name);
    if (c.description) keys.add(c.description);
  }
  cleanup();
  for (const workflow_mode of [0, 1, 2, 3]) {
    const bag = toBag({ workflow_mode, color_look: 1, exposure_fusion: 1 });
    rigs.push(mount({ bag, processVersion: 1 }, { gamutOpen: true }, true));
    cleanup();
  }
  rigs.push(mount({ preview: "missing", frame: "missing" }));
  cleanup();
  rigs.push(mount({ filename: "photo.jpg" }));
  cleanup();
  const notified = mount({ preview: null });
  rigs.push(notified);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Auto curve" })));
  await waitFor(() => expect(notified.notices).toEqual([NO_PREVIEW_NOTICE]));
  cleanup();
  for (const rig of rigs) for (const k of rig.asked) keys.add(k);
  return keys;
}

describe("Base Curve in other languages", () => {
  it("declares the languages it ships, and needs the Safelight that reads them", () => {
    const files = readdirSync(LOCALES).map((f) => f.replace(/\.json$/, "")).sort();
    expect([...manifest.languages.available].sort()).toEqual(files);
    expect(manifest.minAppVersion).toBe("3.2.11");
  });

  it("translates every key it shows, in every language, with the same placeholders", async () => {
    const keys = [...(await shownKeys())].sort();
    for (const code of manifest.languages.available) {
      const table = locale(code);
      expect(keys.filter((k) => !(k in table)), `${code} is missing`).toEqual([]);
      expect(Object.keys(table).filter((k) => !keys.includes(k)), `${code} has unused`).toEqual([]);
      for (const k of keys) expect(placeholders(table[k]), `${code} ${k}`).toEqual(placeholders(k));
    }
  });

  it("labels its controls in the language in use, and keeps Undo's step names in English", () => {
    const fr = locale("fr");
    const rig = mount({ language: "fr", messages: fr, bag: toBag({ workflow_mode: 3 }) });
    expect(screen.getByRole("combobox", { name: fr["Workflow mode"] })).toBeTruthy();
    expect(screen.getByRole("button", { name: fr["Auto curve"] })).toBeTruthy();
    expect(rig.graph().label).toBe(fr["Base curve"]);
    const contrast = screen.getByRole("slider", { name: fr.Contrast });
    fireEvent.change(contrast, { target: { value: "20" } });
    fireEvent.mouseUp(contrast);
    expect(rig.commits.at(-1)).toBe("Base Curve contrast");
  });

  it("names the maker presets in the language in use, and keeps the cameras' names", () => {
    const de = locale("de");
    mount({ language: "de", messages: de });
    const options = [...screen.getByRole("combobox", { name: de.Presets }).querySelectorAll("option")].map((o) => o.textContent);
    expect(options).toContain("Nikon D750");
    expect(options).toContain("Wie Canon EOS");
    expect(options).toContain("Wie Nikon, Variante");
  });
});
