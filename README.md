# Base Curve

A Safelight extension that adds **Base Curve**, a display transform built on a curve you draw. It is a port of Christian Bouhon's base curve module (see Credits), which keeps the classic base curve and adds three scene-referred tone-mapping methods, exposure fusion, colour looks and gamut compression. The extension also adds a **Base Curve** panel in Develop to edit it. It needs Safelight 3.2.10 or later.

## What it adds

Base Curve appears in Develop's Display transform menu (in the bottom bar) and in Preferences, where the default display transform is set. A photo's pick and its settings are saved with the photo. A preset or Copy Settings that includes the Display transform field carries all of Base Curve's settings, the curve's nodes included.

The **Base Curve** panel docks on Develop's right-hand side. When the open photo renders with another transform, the panel offers **Use Base Curve** to switch to it. Right-click the panel's header and choose Reset to defaults to start over. Each slider gesture, node edit, menu choice that sets a parameter and preset is one undo step, as are **Use Base Curve**, **Auto curve** and **Bright scene**. **Graph scale**, **Default method**, **Node sliders**, the Show and Hide of **Gamut and options**, **Pick luminance** and **Adjust on image** add no undo step of their own: they are view settings, preferences and tools. A curve edit made with Adjust on image is a step, as any node edit is.

## Tone-mapping methods

**Workflow mode** picks what happens after the curve. Switching from Display to a scene method starts that method afresh: the curve goes back to a straight line, the look to Neutral, and Highlights, Shadows, Contrast, Saturation and Balance to their defaults. Switching to Cinematic DRT from any other method sets Roll-off to 0, and Shadows, which that method doesn't use, to 0 too. Switching away from it puts Shadows back to its default.

- **Display**: the classic base curve. The curve is the whole rendering, as camera makers' curves are. Preserve colours picks how the curve treats colour: per channel, or through a norm (luminance, max RGB, average, sum, norm, power) that keeps hue.
- **Kinematic**: an ACES 1.0 tone curve (Narkowicz's fit) with a luminance-adaptive shoulder taken from JzAzBz lightness.
- **Dynamic**: the same, with the ACES RRT+ODT fit (Hill's BakingLab fit).
- **Cinematic DRT** (the default): a display rendering in Oklab. It works on a vector norm of lightness and chroma, compresses chroma before the tone curve, and sends highlights to white. **Contrast** applies to this method only.

The scene methods share sliders under Workflow mode: Highlights (the gain before tone mapping), Shadows (not in Cinematic DRT), Saturation, Balance (saturation between shadows and highlights), Hue/sat (highlight hue and saturation) and Roll-off (highlight desaturation). The **Gamut and options** section holds the gamut compression (smoothness, purity boost, and a threshold and limit for cyan, magenta and yellow), the colour space whose luminance weights the module uses, and the **Default method** that Use Base Curve and Reset start from. A **Colour look** (Natural, Portrait, Vibrant, Nature, Blue sky, Soft warm, Soft, Deep cool, Authentic cinema or Bright atmosphere) is a 3×3 matrix with its own opacity, in every method.

## The curve

The graph shows the curve the photo renders with:

- Drag a node to move it. Drag on empty space to add one, or Ctrl+click on the curve. A curve holds up to 20 nodes.
- Dragging a node past its neighbour deletes it. Right-click deletes a node, or puts an end node back in its corner. Ctrl+right-click puts a node back on the diagonal.
- Double-click resets the curve: to a straight line in a scene method, and in Display to the camera's preset curve, or its maker's when the camera has none.
- Shift+wheel moves the node under the pointer.
- With the Accessibility extension's **Keyboard canvas editing** on, the graph also takes focus, as core's tone curve does. Its keys are the core curves' keys. The arrow keys move the selected node (Shift ×10, Ctrl ×0.1). **Page Up** and **Page Down** select the next or previous node, and **Home** and **End** the first or last. **Enter** adds a node on the curve after the selected one, and **Delete** removes it or puts an end node back in its corner. With it off, the graph takes no keys, and the arrow keys keep stepping through photos.
- **Graph scale**, under the graph, stretches the shadows on a log scale. **Node sliders** shows the selected node's x and y as sliders.

**Auto curve** builds a curve from the histogram of the camera's embedded JPEG: 5 nodes in the scene methods, 7 in Display. **Bright scene** does the same for high-key scenes. Both need a RAW with an embedded preview.

**Pick luminance** marks the luminance of a point or a dragged area on the graph, so you can see which node acts on it. **Adjust on image** lets you hover the photo and turn the wheel to raise or lower the curve where that pixel sits. It moves the nearest node, or adds one, and a readout beside the pointer shows how far the curve lifts or lowers that pixel, in percent of the range. Ctrl+wheel still zooms and Space still pans, and Esc ends it.

The **Presets** menu lists the module's 18 maker curves. When the photo's camera matches one, it also lists that camera's own curve (14 cameras). Applying one switches to Display and writes the whole preset, as the original does: it also sets the colour space to sRGB (Rec.709) and every gamut threshold and limit to 0. Those values stay if you then switch to a scene method. Reset, and Use Base Curve, start from the **Default method** and write Rec.2020 and the gamut defaults instead. When the Default method is Display, they also write the curve of the camera's preset, or its maker's when the camera has none, in the Display method.

## Exposure fusion

**Fusion** blends two or three copies of the photo, each pushed by **Shift** stops, with Mertens' weights (well-exposedness, saturation and local contrast) over a Laplacian pyramid of up to 8 levels. **Bias** sets whether the copies go up, down or both ways. The curve is applied to every copy before the blend, and the method after it.

## Older processing

On process version 1, Safelight applies its own shoulder before any display transform, so Base Curve receives highlights already compressed. The panel shows an **Older processing** badge. Re-render the photo with the current processing for the module's own rendering.

## Languages

From 1.2.0, on Safelight 3.2.11 or newer, the panel and the transform's name in the display transform menu follow Safelight's language: English, French, German, Simplified Chinese and Traditional Chinese. The translations are in `locales/`, keyed by the English text. Undo's step names stay in English, because they are saved with the edit, and the camera presets keep their cameras' names.

## Differences from the original module

- **Working space.** Safelight hands the transform linear Rec.709. Base Curve converts it to linear Rec.2020, the original's default working space, and uses that profile's matrices for luminance and JzAzBz. It returns Rec.709, sRGB-encoded with the sign kept.
- **Exposure.** No offset stands in for the original's default +0.7 EV. Safelight's camera exposure is the starting point.
- **The curve's table** is reproduced exactly, from the spline, without a texture:
  - 65,536 steps, read at `floor(v·65536)`;
  - the extrapolation switches in at 1.0;
  - anything below 1/65536 maps to black.
  The GPU evaluates the spline in single precision, within one table step of the original.
- **Node order.** A node whose x isn't above the previous one is ignored, where the original would keep a stale table. The panel never writes one.
- **Not-a-number input** becomes 0 on entry, where the original's post-process makes it 1.
- **The CPU path is the reference.** Where the original's GPU kernel differs, it is not followed. Most visibly, its yellow gamut compression is undefined there.
- **The graph's log scale** uses the true inverse of its mapping. The original's has an off-by-two.
- **Defaults.** Scene methods store Preserve colours as none, the state the original's panel forces. A photo never opened with Base Curve renders the declared defaults (Cinematic DRT), whatever the Default method setting says. That setting shapes what Use Base Curve and Reset write.
- **Fusion depth** follows the pass resolution, as the original's follows the darkroom's zoom: 256 × the render's long edge over the photo's long edge. Develop, export and thumbnails therefore fuse over different numbers of levels, as the original's darkroom, export and preview do.
- **Fusion and crop.** Fusion sees the uncropped frame, where the original crops before the base curve.
- **Fusion at the edges of support:**
  - Fusion is stored at half precision, about 1e-3 relative.
  - On values above 100 with copies far apart (stops 2) the error reaches about 8e-3, and the method then clips such values to 1.
  - Without float render targets, or when the pyramid doesn't fit the pass targets, fusion falls back to the plain curve. The pyramid doesn't fit on frames under 4 pixels, and on a few small or strip-shaped sizes (about 65–97 pixels, or a short side of 5 or 13–41 pixels). Every photo-sized frame fits.
- **Process version 1.** The fused path sees the input before Safelight's path to white.

## Cost

| | |
|---|---|
| Uniforms | 27 rows (17 for the curve, 1 for fusion) |
| Without fusion | per pixel: one spline evaluation and the method's colour work, with no extra passes |
| Fusion draws | 19 at most (2 × levels + 3), each with 51 or fewer texture reads |
| Fusion memory | none extra: the pyramid lives in the two pass targets Safelight already allocates (94 % and 75 % full) |
| Fusion at 4096×2731 | about 1.8 G texture reads a frame, estimated at 25 to 35 ms on a desktop GPU and several times that on an integrated one |
| Fusion's first build | once, the first time fusion is turned on: about 3 s on Direct3D 11 with an RTX 4070 Ti, longer on slower machines. The photo keeps its last frame until the build is done |

Only edits that reach the fusion pre-pass rerun it: the curve, Preserve colours and the fusion settings. Method, look and gamut edits reuse the fused result.

## How it's tested

- **Oracle and twins.** `npm run reference` builds the original's own C with gcc and writes `test/reference/fixtures.json`. It slices `basecurve.c`, `curve_tools.c` and the helpers they use verbatim, and builds them twice, in float and in double. `npm test` checks the TypeScript twins against those fixtures:
  - splines, the table, the extrapolation and every Preserve colours norm, bit for bit;
  - the post-process for all four methods over 204 settings, within 1e-11 of the double build;
  - fusion on synthetic images up to 8 levels, within 5e-6 of the float build;
  - the auto curve's histogram and nodes, exactly;
  - camera and maker matching, and the preset tables.
- **Fusion atlas and panel.** A texel-by-texel model of the fusion atlas checks that no draw overwrites live data, at every level count and at sizes from 8×8 to 8192×5464. The panel, graph, presets, picker and on-image adjustment are tested in jsdom.
- **GPU.** `npm run test:gpu` runs the transform and the fusion pre-pass on Safelight's real renderer (headless Chromium on SwiftShader) against the twins. It covers every method on process versions 1–3, fusion at several sizes, 8-bit targets, dormancy and caching. It needs a SafeLight checkout beside this folder, or `SAFELIGHT_CORE`.

## Credits and licence

A port of the base curve module from Christian Bouhon's [libre-dt-lab](https://github.com/Christian-Bouhon/libre-dt-lab) (`src/iop/basecurve.c`, commit 348375e9a), © 2010–2026 darktable developers, Libre DT-lab Edition © 2026 Christian Bouhon. The original module credits:

- Oklab: Björn Ottosson (2020), [A perceptual color space for image processing](https://bottosson.github.io/posts/oklab/).
- The ACES tone curve approximation (modes 1, 2 and 3): Stephen Hill / BakingLab, [RRTAndODTFit](https://github.com/TheRealMJP/BakingLab/blob/master/BakingLab/ACES.hlsl).
- The ACES 1.0 tone curve approximation (Kinematic): Krzysztof Narkowicz (2016), [ACES Filmic Tone Mapping Curve](https://knarkowicz.wordpress.com/2016/01/06/aces-filmic-tone-mapping-curve/).
- JzAzBz (Kinematic and Dynamic): Muhammad Safdar et al. (2017), [Perceptually uniform color space for image signals including high dynamic range and wide gamut](https://opg.optica.org/oe/fulltext.cfm?uri=oe-25-13-15131), Optics Express.
- Gamut compression and OpenDRT, the inspiration for the vector norm and the pre-tonescale brilliance: Jed Smith, [gamut-compress](https://github.com/jedypod/gamut-compress) and [open-display-transform](https://github.com/jedypod/open-display-transform).

The splines come from darktable's `src/common/curve_tools.c`. Exposure fusion follows Mertens, Kautz and Van Reeth, "Exposure Fusion" (2007), as the original implements it.

GPL-3.0-or-later. See [LICENSE](LICENSE).

## Development

- `npm run build` writes `dist/`.
- `npm test` runs the unit tests and `npm run typecheck` the types.
- `npm run reference` rebuilds the fixtures. It needs gcc (`CC`) and the original's source (`BASECURVE_SOURCE`).
- `npm run test:gpu` runs the GPU spec (`SAFELIGHT_CORE`). Pass a filter after `--` to run one file.
