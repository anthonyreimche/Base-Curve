// Builds test/reference/fixtures.json from libre-dt-lab's own C code.
//
// Copies sections of src/iop/basecurve.c and the helpers it leans on
// (src/common/curve_tools.{c,h}, src/gui/draw.h, src/common/rgb_norms.h,
// src/develop/imageop_math.h, src/common/colorspaces_inline_conversions.h,
// src/common/math.h, src/common/iop_profile.h, src/common/dttypes.h) verbatim
// into .build/<flavour>/core.c, behind a small shim for the darktable and GLib
// types and macros they lean on, compiles harness.c with gcc, runs it over the
// cases below and writes what it printed. The unit tests read the fixtures, so
// they need neither gcc nor the upstream source.
//
// BASECURVE_SOURCE points at the libre-dt-lab clone (default: the one in the
// Safelight cycle folder). Files missing from a sparse working tree are read
// with `git show HEAD:<path>`. CC names the compiler (default gcc).
//
// Two builds: float (as darktable runs) and double (every float a double, the
// double libm, float literals without their f suffix). See harness.c.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { imageHash, syntheticImage } from "./synthetic.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const build = join(here, ".build");
const CLONE = process.env.BASECURVE_SOURCE ?? "D:/Repositories/SafeLight/.claude/cycle/ext-reference/libre-dt-lab/src-repo";
const MODULE_COMMIT = "348375e9a8604173a01b570ec62f0ab7a483db1f";
const CC = process.env.CC ?? "gcc";

// ---------------------------------------------------------------- upstream text

function git(...args) {
  return execFileSync("git", ["-C", CLONE, ...args], { encoding: "utf8", maxBuffer: 1 << 28 });
}

function upstream(file) {
  const path = join(CLONE, file);
  const text = existsSync(path) ? readFileSync(path, "utf8") : git("show", `HEAD:${file}`);
  return text.replace(/\r\n/g, "\n");
}

/** The text from the line holding `start` up to (not including) the line holding `end`, or to the end. */
function section(text, name, start, end) {
  const a = text.indexOf(start);
  if (a < 0) throw new Error(`${name} has no "${start}"`);
  const from = text.lastIndexOf("\n", a) + 1;
  if (end === undefined) return text.slice(from);
  const b = text.indexOf(end, a + start.length);
  if (b < 0) throw new Error(`${name} has no "${end}" after "${start}"`);
  return text.slice(from, text.lastIndexOf("\n", b) + 1);
}

let moduleCommit = MODULE_COMMIT;
let cloneHead = "unknown";
try {
  moduleCommit = git("log", "-1", "--format=%H", "--", "src/iop/basecurve.c").trim();
  cloneHead = git("rev-parse", "HEAD").trim();
} catch {
  console.warn("no git history for the clone: recording the expected module commit unverified");
}
if (moduleCommit !== MODULE_COMMIT) {
  throw new Error(`src/iop/basecurve.c was last changed by ${moduleCommit}, the oracle is written against ${MODULE_COMMIT}`);
}

const FILES = {
  bc: "src/iop/basecurve.c",
  ctC: "src/common/curve_tools.c",
  ctH: "src/common/curve_tools.h",
  draw: "src/gui/draw.h",
  norms: "src/common/rgb_norms.h",
  imop: "src/develop/imageop_math.h",
  cic: "src/common/colorspaces_inline_conversions.h",
  math: "src/common/math.h",
  prof: "src/common/iop_profile.h",
  dtt: "src/common/dttypes.h",
};
const src = Object.fromEntries(Object.entries(FILES).map(([k, f]) => [k, upstream(f)]));

// ---------------------------------------------------------------- the C sources

const FASTEXP = [
  "/* Compiled before the double build redefines float: dt_fast_expf is a bit trick on a 32-bit float. */",
  "#include <stdint.h>",
  "#ifndef DT_OMP_DECLARE_SIMD",
  "#define DT_OMP_DECLARE_SIMD(...)",
  "#endif",
  "typedef float f32;",
  "/* src/common/math.h */",
  section(src.math, "math.h", "union float_int {", "/* __FAST_MATH__"),
  section(src.math, "math.h", "static inline float dt_fast_expf(const float x)", "// fast approximation of 2^-x"),
].join("\n");

const SHIM = `/* ---- shim: the darktable and GLib names the copied code leans on ---- */
typedef int gboolean;
#define TRUE 1
#define FALSE 0
/* glib/gmacros.h */
#define MIN(a, b) (((a) < (b)) ? (a) : (b))
#define MAX(a, b) (((a) > (b)) ? (a) : (b))
#define CLAMP(x, low, high) (((x) > (high)) ? (high) : (((x) < (low)) ? (low) : (x)))
/* src/common/darktable.h */
#define CLAMPS(A, L, H) ((A) > (L) ? ((A) < (H) ? (A) : (H)) : (L))
#define N_(x) x
#define dt_print(...)
#define dt_free_align(A) free(A)
/* basecurve's LUT is a malloc that curve_tools may leave unwritten (spec 7.10); zero it so the oracle is deterministic */
#define malloc(n) calloc(1, (n))
#ifndef DT_OMP_DECLARE_SIMD
#define DT_OMP_DECLARE_SIMD(...)
#endif
#define DT_OMP_FOR(...)
#define DT_OMP_SIMD(...)
#define DT_PIXEL_SIMD_CHANNELS 4
#define DT_CACHELINE_BYTES 64
#define DT_ALIGNED_ARRAY __attribute__((aligned(DT_CACHELINE_BYTES)))
#define DT_ALIGNED_PIXEL __attribute__((aligned(16)))
#define for_each_channel(_var, ...) for(size_t _var = 0; _var < DT_PIXEL_SIMD_CHANNELS; _var++)
#define for_four_channels(_var, ...) for(size_t _var = 0; _var < 4; _var++)
/* src/common/dttypes.h:60-63 */
typedef DT_ALIGNED_PIXEL float dt_aligned_pixel_t[4];
typedef float DT_ALIGNED_ARRAY dt_colormatrix_t[4][4];
/* src/common/dttypes.h:250-253, the NAN-marked branch */
static inline int dt_is_valid_colormatrix(float matrix) { return isfinite(matrix); }
/* src/common/math.h:99-102 */
static inline gboolean dt_isnan(const float val) { return isnan(val); }
/* src/common/math.h:740-744 dt_vector_clipneg, through dt_vector_max's non-SSE branch (math.h:501-502).
   Not sliced: the SSE branch casts the array to __m128, which a double build cannot do. _mm_max_ps and
   MAX agree on NaN (both give the second operand, zero). */
static inline void dt_vector_clipneg(dt_aligned_pixel_t values)
{
  for_four_channels(c) values[c] = MAX(values[c], 0.0f);
}
/* src/common/imagebuf.h, src/common/darktable.h: plain heap in place of aligned allocations */
static inline float *dt_alloc_align_float(const size_t nfloats) { return (float *)calloc(nfloats, sizeof(float)); }
static inline void dt_iop_image_fill(float *const buf, const float fill_value, const size_t width, const size_t height, const size_t ch)
{
  for(size_t k = 0; k < width * height * ch; k++) buf[k] = fill_value;
}
/* the plumbing process_lut/process_fusion/commit_params go through */
typedef int dt_colorspaces_color_profile_type_t;
typedef int dt_iop_color_intent_t;
#define DT_IOP_COLOR_ICC_LEN 512
typedef struct dt_iop_roi_t { int x, y, width, height; float scale; } dt_iop_roi_t;
typedef struct dt_dev_pixelpipe_t { int unused; } dt_dev_pixelpipe_t;
typedef struct dt_dev_pixelpipe_iop_t { void *data; dt_dev_pixelpipe_t *pipe; float iscale; int colors; } dt_dev_pixelpipe_iop_t;
typedef struct dt_iop_module_t { void *gui_data; } dt_iop_module_t;
typedef void dt_iop_params_t;
typedef struct dt_iop_basecurve_gui_data_t { gboolean hover_editing; int pd; } dt_iop_basecurve_gui_data_t;
#define dt_pipe_is_preview(pipe) 0
#define dt_preview_data_store(...) ((void)0)
#define dt_iop_copy_image_roi(...) ((void)0)
/* GLib's g_regex_match_simple(pattern, string, G_REGEX_CASELESS, G_REGEX_MATCH_ANCHORED): PCRE, caseless, anchored at
   the start only (no end anchor), an invalid pattern matches nothing. regex.h is not in MinGW and POSIX ERE would not
   say the same anyway (a leading * is a literal there, an error in PCRE). This is the subset every pattern in the
   preset tables uses: literals, '.', and the quantifiers * + ? on one atom; anything else stops the harness. */
#define G_REGEX_CASELESS 1
#define G_REGEX_MATCH_ANCHORED 2
#define g_strdup(s) strdup(s)
#define g_free(p) free(p)
typedef struct { char c; int any; int quant; } rx_atom_t;
static int rx_compile(const char *p, rx_atom_t *atoms, int *n)
{
  *n = 0;
  for(; *p; p++)
  {
    const char ch = *p;
    if(ch == '*' || ch == '+' || ch == '?')
    {
      if(*n == 0) return 0;                      /* nothing to repeat */
      if(atoms[*n - 1].quant)
      {
        if(ch == '*') return 0;                  /* quantifier after a quantifier */
        fprintf(stderr, "harness: lazy/possessive regex quantifiers are not implemented\\n");
        exit(1);
      }
      atoms[*n - 1].quant = ch == '*' ? 1 : ch == '+' ? 2 : 3;
      continue;
    }
    if(strchr("()[]{}|^$\\\\", ch))
    {
      fprintf(stderr, "harness: regex metacharacter '%c' is not implemented\\n", ch);
      exit(1);
    }
    atoms[*n].c = ch;
    atoms[*n].any = ch == '.';
    atoms[*n].quant = 0;
    (*n)++;
  }
  return 1;
}
static int rx_one(const rx_atom_t *at, const char ch)
{
  if(!ch) return 0;
  return at->any ? ch != '\\n' : tolower((unsigned char)ch) == tolower((unsigned char)at->c);
}
static int rx_match_at(const rx_atom_t *a, const int n, const int i, const char *s)
{
  if(i == n) return 1;
  const rx_atom_t *at = &a[i];
  if(!at->quant) return rx_one(at, *s) && rx_match_at(a, n, i + 1, s + 1);
  const int min = at->quant == 2 ? 1 : 0;
  const int max = at->quant == 3 ? 1 : 1 << 30;
  int cnt = 0;
  while(cnt < max && rx_one(at, s[cnt])) cnt++;
  for(; cnt >= min; cnt--)
    if(rx_match_at(a, n, i + 1, s + cnt)) return 1;
  return 0;
}
static gboolean g_regex_match_simple(const char *pattern, const char *string, int compile_flags, int match_flags)
{
  (void)compile_flags; (void)match_flags;
  rx_atom_t *atoms = (rx_atom_t *)calloc(strlen(pattern) + 1, sizeof(rx_atom_t));
  int n = 0;
  const int valid = rx_compile(pattern, atoms, &n);
  const gboolean res = valid && rx_match_at(atoms, n, 0, string);
  free(atoms);
  return res;
}
`;

// What the harness needs from the copied code, kept in the same file so the double build's float/literal rewrite covers it.
const GLUE = `
/* ---- harness glue ---- */
static const dt_iop_order_iccprofile_info_t *harness_profile = NULL;
/* src/common/iop_profile.c:1025 dt_ioppr_get_pipe_current_profile_info, as the harness's one work profile */
static const dt_iop_order_iccprofile_info_t *dt_ioppr_get_pipe_current_profile_info(const dt_iop_module_t *module,
                                                                                      const dt_dev_pixelpipe_t *pipe)
{
  (void)module; (void)pipe;
  return harness_profile;
}
`;

function coreText() {
  const bc = src.bc;
  const luminanceSwitch = section(bc, "basecurve.c", "  switch(d->color_space)", "  const size_t wd = roi_in->width");
  return [
    SHIM,
    "/* src/common/curve_tools.h */",
    section(src.ctH, "curve_tools.h", "// Curve Types", "// clang-format off"),
    "/* src/common/curve_tools.c */",
    section(src.ctC, "curve_tools.c", "#define EPSILON", "// clang-format off"),
    "/* src/gui/draw.h */",
    section(src.draw, "draw.h", "typedef struct dt_draw_curve_t", "/** set color based"),
    section(src.draw, "draw.h", "static inline dt_draw_curve_t *dt_draw_curve_new(", "static inline void dt_draw_curve_calc_values_V2_nonperiodic("),
    section(src.draw, "draw.h", "static inline float dt_draw_curve_calc_value(", "// linear x linear y"),
    "/* src/common/iop_profile.h */",
    section(src.prof, "iop_profile.h", "typedef struct dt_iop_order_iccprofile_info_t", "/** must be called before using profile_info"),
    section(src.prof, "iop_profile.h", "static inline float extrapolate_lut(", "static inline void dt_ioppr_rgb_matrix_to_xyz("),
    "/* src/common/dttypes.h */",
    section(src.dtt, "dttypes.h", "static inline float max3f(", "static inline float min3f("),
    "/* src/common/colorspaces_inline_conversions.h */",
    section(src.cic, "colorspaces_inline_conversions.h", "static inline void dt_apply_transposed_color_matrix(", "aligned(in,out,matrix_row0,matrix_row1,matrix_row2)"),
    section(src.cic, "colorspaces_inline_conversions.h", "static inline float dt_camera_rgb_luminance(", "static inline void dt_XYZ_D50_2_XYZ_D65("),
    section(src.cic, "colorspaces_inline_conversions.h", "static inline void dt_XYZ_2_JzAzBz(", "static inline void dt_JzAzBz_2_JzCzhz("),
    section(src.cic, "colorspaces_inline_conversions.h", "static inline void dt_JzAzBz_2_XYZ(", "// Convert CIE 1931 2"),
    "/* src/common/rgb_norms.h */",
    section(src.norms, "rgb_norms.h", "typedef enum dt_iop_rgb_norms_t", "// clang-format off"),
    "/* src/develop/imageop_math.h */",
    section(src.imop, "imageop_math.h", "static inline void dt_iop_estimate_exp(", "/** Copy alpha channel"),
    GLUE,
    "/* src/iop/basecurve.c */",
    section(bc, "basecurve.c", "#define DT_IOP_TONECURVE_RES 256", "DT_MODULE_INTROSPECTION(12"),
    section(bc, "basecurve.c", "typedef struct dt_iop_basecurve_node_t", "static const float color_looks"),
    section(bc, "basecurve.c", "static const float color_looks[11][9]", "int legacy_params"),
    section(bc, "basecurve.c", "typedef struct basecurve_preset_t", "typedef struct dt_iop_basecurve_global_data_t"),
    section(bc, "basecurve.c", "static gboolean _match(", "void reload_defaults("),
    section(bc, "basecurve.c", "static float exposure_increment(", "/* ---- preview-data service"),
    section(bc, "basecurve.c", "static inline float _aces_tone_map(", "void init_pipe("),
    section(bc, "basecurve.c", "static void _compute_histogram_from_thumbnail(", "static void _basecurve_compute_common("),
    "/* process_lut's luminance coefficients (bc:2176-2189, the same switch as process_fusion's), as a function */",
    "static void harness_lum_coeffs(const dt_iop_basecurve_data_t *const d, float *rc, float *gc, float *bc)",
    "{",
    "  float r_coeff_lum, g_coeff_lum, b_coeff_lum;",
    luminanceSwitch,
    "  *rc = r_coeff_lum; *gc = g_coeff_lum; *bc = b_coeff_lum;",
    "}",
  ].join("\n");
}

/** Float literals lose their f suffix, so the double build runs on the decimals the source says. */
const stripFloatSuffix = (text) => text.replace(/(?<![\w.])((?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?)[fF](?![\w.])/g, "$1");

function compile(name, defines, core) {
  const dir = join(build, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "core.c"), core);
  writeFileSync(join(dir, "fastexp.c"), FASTEXP);
  writeFileSync(join(dir, "harness.c"), readFileSync(join(here, "harness.c"), "utf8"));
  const exe = join(dir, process.platform === "win32" ? "harness.exe" : "harness");
  // -ffp-contract=off: no fused multiply-adds, so each operation rounds as written.
  const args = ["-O2", "-ffp-contract=off", "-std=gnu11", "-Wall", ...defines, "-I", dir, "-o", exe, join(dir, "harness.c"), "-lm"];
  const res = spawnSync(CC, args, { cwd: dir, encoding: "utf8" });
  writeFileSync(join(dir, "compile.log"), `${CC} ${args.join(" ")}\n${res.stdout}${res.stderr}`);
  if (res.stderr) process.stderr.write(`[${name}] ${res.stderr}`);
  if (res.status !== 0) throw new Error(`${name}: ${CC} exited ${res.status}`);
  return exe;
}

mkdirSync(build, { recursive: true });
const CORE = coreText();
const EXES = {
  float: compile("float", [], CORE),
  double: compile("double", ["-DBASECURVE_DOUBLE"], stripFloatSuffix(CORE)),
};
const compilerVersion = execFileSync(CC, ["--version"], { encoding: "utf8" }).split("\n")[0].trim();

// ---------------------------------------------------------------- the work profile

const mul3 = (a, b) => a.map((row) => [0, 1, 2].map((j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]));
const mulv = (m, v) => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
function inv3(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [
    [A / det, -(b * i - c * h) / det, (b * f - c * e) / det],
    [B / det, (a * i - c * g) / det, -(a * f - c * d) / det],
    [C / det, -(a * h - b * g) / det, (a * e - b * d) / det],
  ];
}

/**
 * darktable's linear Rec.2020 work profile as lcms2 and the ICC file hand it over: primaries
 * (0.708,0.292) (0.170,0.797) (0.131,0.046), white D65 (0.3127,0.3290); RGB->XYZ built from them,
 * Bradford-adapted from that white to the PCS D50 (0.9642, 1, 0.8249, lcms's cmsD50_XYZ) as
 * cmsCreateRGBProfile does for the colorant tags, each colorant stored as s15Fixed16 (round(v * 65536) / 65536).
 * matrix_in is that matrix (XYZ = matrix_in * rgb, row 1 the Y row); matrix_out its double-precision inverse.
 */
function rec2020Profile() {
  const primaries = { r: [0.708, 0.292], g: [0.17, 0.797], b: [0.131, 0.046] };
  const white = [0.3127, 0.329];
  const xyz = ([x, y]) => [x / y, 1, (1 - x - y) / y];
  const cols = [xyz(primaries.r), xyz(primaries.g), xyz(primaries.b)];
  const P = [0, 1, 2].map((row) => cols.map((col) => col[row]));
  const w = xyz(white);
  const S = mulv(inv3(P), w);
  const toXyz65 = P.map((row) => row.map((v, j) => v * S[j]));
  const BRADFORD = [[0.8951, 0.2664, -0.1614], [-0.7502, 1.7135, 0.0367], [0.0389, -0.0685, 1.0296]];
  const d50 = [0.9642, 1, 0.8249];
  const src = mulv(BRADFORD, w);
  const dst = mulv(BRADFORD, d50);
  const scale = [[dst[0] / src[0], 0, 0], [0, dst[1] / src[1], 0], [0, 0, dst[2] / src[2]]];
  const adapt = mul3(inv3(BRADFORD), mul3(scale, BRADFORD));
  const exact = mul3(adapt, toXyz65);
  const q = (v) => Math.round(v * 65536) / 65536;
  const matrixIn = exact.map((row) => row.map(q));
  return { exact, matrixIn, matrixOut: inv3(matrixIn), primaries, white, d50 };
}
const PROFILE = rec2020Profile();
const flat = (m) => m.flat();
const PROFILE_CMD = `W mat ${[...flat(PROFILE.matrixIn), ...flat(PROFILE.matrixOut)].map((v) => v.toPrecision(17)).join(" ")}`;

// ---------------------------------------------------------------- the cases

const num = (v) => (Number.isNaN(v) ? "nan" : v === Infinity ? "inf" : v === -Infinity ? "-inf" : Number(v).toPrecision(17));
const SPLINE = { CUBIC: 0, CATMULL: 1, HERMITE: 2 };
const TYPE_NAMES = ["cubic spline", "catmull-rom", "monotone hermite"];

const IDENTITY3 = [[0, 0], [0.5, 0.5], [1, 1]];
const S_CURVE = [[0, 0], [0.25, 0.15], [0.5, 0.5], [0.75, 0.88], [1, 1]];

function defaults(mode, over = {}) {
  return {
    nodes: IDENTITY3, type: SPLINE.CUBIC, fusion: 0, stops: 1, bias: 1, preserve: 0, mode,
    shadow_lift: mode === 3 ? 0 : 1, highlight_gain: 1, ucs: 0.2, saturation_boost: 0, gamut_strength: 0,
    highlight_corr: 0, color_space: 2, color_look: 0, look_opacity: 1, use_rolloff: 0, contrast: 1, purity: 0,
    thc: 0.15, thm: 0.15, thy: 0.15, limc: 0.2, limm: 0.3, limy: 0.2, ...over,
  };
}

const PARAM_ORDER = ["fusion", "stops", "bias", "preserve", "mode", "shadow_lift", "highlight_gain", "ucs", "saturation_boost", "gamut_strength", "highlight_corr", "color_space", "color_look", "look_opacity", "use_rolloff", "contrast", "purity", "thc", "thm", "thy", "limc", "limm", "limy"];
const INT_PARAMS = new Set(["fusion", "preserve", "mode", "color_space", "color_look"]);
function pCommand(p) {
  const nodes = p.nodes.map(([x, y]) => `${num(x)} ${num(y)}`).join(" ");
  const rest = PARAM_ORDER.map((k) => (INT_PARAMS.has(k) ? String(p[k]) : num(p[k]))).join(" ");
  return `P ${p.nodes.length} ${p.type} ${nodes} ${rest}`;
}

/** Round to 12 significant digits (the double build's values; 17 would only bloat the file). */
const r12 = (v) => (typeof v === "number" ? Number(v.toPrecision(12)) : v);
const deepRound = (v) => (Array.isArray(v) ? v.map(deepRound) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deepRound(x)])) : r12(v));

/** One run of the harness: commands in, a JSON value per command out. */
class Script {
  constructor() {
    this.lines = [];
    this.handlers = [];
  }
  add(line, handler) {
    this.lines.push(line);
    this.handlers.push(handler);
  }
  run(exe) {
    const out = execFileSync(exe, { input: this.lines.join("\n") + "\n", maxBuffer: 1 << 30, cwd: build }).toString().split(/\r?\n/);
    if (out[out.length - 1] === "") out.pop();
    if (out.length !== this.lines.length) throw new Error(`${exe} printed ${out.length} lines for ${this.lines.length} commands`);
    out.forEach((l, i) => this.handlers[i]?.(JSON.parse(l)));
  }
}

// ---- a) splines

const NODE_SETS = [
  ["identity, 2 nodes", [[0, 0], [1, 1]]],
  ["identity, 3 nodes", IDENTITY3],
  ["S-curve, 5 nodes", S_CURVE],
  ["auto-like, 5 nodes (scene)", [[0, 0], [0.0725, 0.035], [0.31, 0.5], [0.78, 0.95], [1, 1]]],
  ["auto-like, 7 nodes (display)", [[0, 0], [0.043, 0.035], [0.12, 0.15], [0.33, 0.45], [0.61, 0.75], [0.86, 0.9], [1, 1]]],
  ["20 nodes, stepped", Array.from({ length: 20 }, (_, i) => [i / 19, [0, 0.02, 0.03, 0.2, 0.22, 0.25, 0.4, 0.41, 0.55, 0.56, 0.6, 0.8, 0.82, 0.83, 0.9, 0.91, 0.95, 0.97, 0.99, 1][i]])],
  ["last node x < 1", [[0, 0], [0.3, 0.4], [0.6, 0.7], [0.8, 0.9]]],
  ["first node x > 0", [[0.1, 0.05], [0.5, 0.5], [1, 1]]],
  ["nearly coincident x", [[0, 0], [0.5, 0.4], [0.50000012, 0.7], [1, 1]]],
  ["equal x (invalid)", [[0, 0], [0.5, 0.4], [0.5, 0.7], [1, 1]]],
  ["steep start", [[0, 0], [0.01, 0.5], [1, 1]]],
  ["non-monotone y", [[0, 0], [0.3, 0.8], [0.6, 0.2], [1, 1]]],
  ["last y < 1", [[0, 0], [0.5, 0.5], [1, 0.8]]],
  ["raised ends", [[0, 0.1], [1, 0.9]]],
];
const CURVE_INPUTS = [-0.5, 0, 1e-6, 1 / 65536, 0.25, 0.5, 0.75, 0.999999, 1, 1.5, 2, 8, 100].map(Math.fround);

function tableIndices(nodes) {
  const set = new Set([0, 1, 2, 3, 65532, 65533, 65534, 65535]);
  for (let i = 0; i < 65536; i += 128) set.add(i);
  for (const [x] of nodes) {
    const c = Math.floor(Math.fround(x) * 65535);
    for (let d = -2; d <= 2; d++) if (c + d >= 0 && c + d <= 65535) set.add(c + d);
  }
  return [...set].sort((a, b) => a - b);
}

// ---- inputs

const GREYS = [0, 0.01, 0.05, 0.18, 0.5, 1, 2, 4, 16];
const POSTPROCESS_INPUTS = [
  [0, 0, 0], [1e-5, 1e-5, 1e-5], [0.001, 0.001, 0.001], ...GREYS.slice(1).map((g) => [g, g, g]), [0.9, 0.9, 0.9],
  [0.5, 0, 0], [0, 0.5, 0], [0, 0, 0.5], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5],
  [4, 0, 0], [0, 4, 0], [0, 0, 4], [8, 8, 0], [0, 8, 8], [8, 0, 8],
  [0.45, 0.28, 0.2], [0.2, 0.3, 0.6], [0.1, 0.25, 0.08], [0.9, 0.7, 0.5], [16, 12, 9], [2, 1.5, 0.2],
  [-0.1, 0.5, 0.2], [0.3, -0.05, 0.1], [-0.2, -0.2, -0.2], [0.5, 0.4, -0.3],
  [1e6, 5, 5], [2e6, -2e6, 3e6],
].map((t) => t.map(Math.fround));

const APPLY_CURVE_INPUTS = [
  [0, 0, 0], [1e-9, 1e-9, 1e-9], [1e-6, 2e-6, 3e-6], [1e-5, 2e-5, 3e-5], [0.0001, 0.0002, 0.00015], [0.01, 0.02, 0.015],
  [0.05, 0.05, 0.05], [0.18, 0.18, 0.18], [0.18, 0.12, 0.06], [0.5, 0.5, 0.5], [0.9, 0.8, 0.1], [1, 1, 1], [1.5, 1.2, 0.3],
  [2, 2, 2], [4, 1, 0.2], [16, 16, 16], [100, 5, 2], [-0.1, 0.4, 0.2], [0.4, -0.1, 0.3], [-0.3, -0.2, -0.1], [0.8, 0, 0],
  [0, 0.8, 0], [0, 0, 0.8], [1, 0, 0], [0, 1, 0], [0, 0, 1], [3, 0, 0], [0, 0, 3], [0.5, 0.5, 0], [0.99999, 0.99999, 0.99999],
  [1.00001, 1, 1], [0.7, 0.7, 1.2],
].map((t) => t.map(Math.fround));

const NON_FINITE_INPUTS = [[NaN, 0.5, 0.5], [0.5, NaN, 0.5], [0.5, 0.5, NaN], [Infinity, 0.1, 0.1], [0.1, -Infinity, 0.1]];

const inputsCommand = (list) => `IN ${list.length} ${list.flat().map(num).join(" ")}`;

const RUN = { float: new Script(), double: new Script() };
const results = { float: {}, double: {} };

/** Queue the same commands on both builds; `collect` gets each build's results by key. */
function both(make) {
  for (const flavour of ["float", "double"]) make(RUN[flavour], flavour, results[flavour]);
}

// a) splines
const splineCases = [];
for (const [setName, nodes] of NODE_SETS) {
  for (const [typeKey, type] of Object.entries(SPLINE)) {
    const entry = { name: `${setName}, ${TYPE_NAMES[type]}`, type, nodes: nodes.map((n) => n.map(Math.fround)), indices: tableIndices(nodes), inputs: CURVE_INPUTS, typeKey };
    splineCases.push(entry);
    both((script, flavour) => {
      const p = defaults(3, { nodes, type });
      script.add("RESET");
      script.add("W none");
      script.add(pCommand(p), (committed) => (entry[flavour] = { coeffs: committed.coeffs }));
      script.add(`SPL ${type} ${nodes.length} ${nodes.map(([x, y]) => `${num(x)} ${num(y)}`).join(" ")}`, (r) => (entry[flavour].set = r));
      script.add(`TBL ${entry.indices.length} ${entry.indices.join(" ")}`, (t) => (entry[flavour].table = t));
      script.add(`CRV ${CURVE_INPUTS.length} ${CURVE_INPUTS.map(num).join(" ")}`, (v) => (entry[flavour].values = v));
      // the second commit takes the set_point path (same type and node count)
      script.add(pCommand(p));
      script.add(`TBL ${entry.indices.length} ${entry.indices.join(" ")}`, (t) => (entry[flavour].recommit = t));
    });
  }
}

// b) apply_curve
const CURVE_CASES = [
  ["identity", defaults(3, { nodes: IDENTITY3 })],
  ["S-curve (monotone hermite)", defaults(3, { nodes: S_CURVE, type: SPLINE.HERMITE })],
  ["last node x < 1", defaults(3, { nodes: [[0, 0], [0.5, 0.6], [0.8, 0.85]] })],
];
const MULS = [1, Math.fround(2 ** 1.3)];
const NORM_NAMES = ["none (apply_curve falls through to average)", "luminance", "max RGB", "average RGB", "sum RGB", "norm RGB", "basic power"];
const applyCurveCases = [];
for (const [curveName, p] of CURVE_CASES) {
  for (const profile of ["none", "rec2020"]) {
    for (const norm of [-1, 0, 1, 2, 3, 4, 5, 6]) {
      for (const mul of MULS) {
        const entry = { curve: curveName, profile, norm, normName: norm < 0 ? "apply_legacy_curve" : NORM_NAMES[norm], mul };
        applyCurveCases.push(entry);
        both((script, flavour) => {
          script.add("RESET");
          script.add(profile === "none" ? "W none" : PROFILE_CMD);
          script.add(pCommand(p));
          script.add(inputsCommand(APPLY_CURVE_INPUTS));
          script.add(`AC ${norm} ${num(mul)}`, (out) => (entry[flavour] = out));
        });
      }
    }
  }
}
// non-finite inputs through the curve and the post-process (nulls are NaN)
const nonFinite = { inputs: NON_FINITE_INPUTS.map((t) => t.map((v) => (Number.isNaN(v) ? "NaN" : v === Infinity ? "Infinity" : v === -Infinity ? "-Infinity" : v))), cases: [] };
for (const [label, norm] of [["apply_legacy_curve", -1], ["apply_curve, luminance", 1], ["apply_curve, max RGB", 2]]) {
  const entry = { what: label };
  nonFinite.cases.push(entry);
  both((script, flavour) => {
    script.add("RESET");
    script.add("W none");
    script.add(pCommand(CURVE_CASES[0][1]));
    script.add(inputsCommand(NON_FINITE_INPUTS));
    script.add(`AC ${norm} 1`, (out) => (entry[flavour] = out));
  });
}
for (const mode of [0, 1, 2, 3]) {
  const entry = { what: `apply_postprocess, mode ${mode}` };
  nonFinite.cases.push(entry);
  both((script, flavour) => {
    script.add("RESET");
    script.add("W none");
    script.add(pCommand(defaults(mode)));
    script.add(inputsCommand(NON_FINITE_INPUTS));
    script.add("PP", (out) => (entry[flavour] = out));
  });
}

// c) apply_postprocess
const GAMUT = { thc: 0.25, thm: 0.1, thy: 0.3, limc: 0.35, limm: 0.15, limy: 0.5 };
const SETTINGS = [
  ["defaults", {}],
  ["highlight_gain 0.4", { highlight_gain: 0.4 }],
  ["highlight_gain 1.7", { highlight_gain: 1.7 }],
  ["shadow_lift 0.3", { shadow_lift: 0.3 }],
  ["shadow_lift 1.6", { shadow_lift: 1.6 }],
  ["shadow_lift 1", { shadow_lift: 1 }],
  ["ucs -0.5", { ucs: -0.5 }],
  ["ucs 0.6", { ucs: 0.6 }],
  ["ucs 0", { ucs: 0 }],
  ["saturation_boost -0.6", { saturation_boost: -0.6 }],
  ["saturation_boost 0.8", { saturation_boost: 0.8 }],
  ["ucs 0, saturation_boost 0.5", { ucs: 0, saturation_boost: 0.5 }],
  ["gamut_strength 0.5, off-default thresholds and limits", { gamut_strength: 0.5, ...GAMUT }],
  ["gamut_strength 1, off-default thresholds and limits", { gamut_strength: 1, ...GAMUT }],
  ["highlight_corr -0.7", { highlight_corr: -0.7 }],
  ["highlight_corr 0.6", { highlight_corr: 0.6 }],
  ["color_space 0", { color_space: 0 }],
  ["color_space 1", { color_space: 1 }],
  ["color_space 2", { color_space: 2 }],
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((look) => [
    [`color_look ${look}, opacity 1`, { color_look: look, look_opacity: 1 }],
    [`color_look ${look}, opacity 0.4`, { color_look: look, look_opacity: 0.4 }],
  ]),
  ["use_rolloff 0.5", { use_rolloff: 0.5 }],
  ["use_rolloff 1", { use_rolloff: 1 }],
  ["contrast 0.8", { contrast: 0.8 }],
  ["contrast 1.2", { contrast: 1.2 }],
  ["purity_boost -0.3, gamut_strength 0.6", { purity: -0.3, gamut_strength: 0.6 }],
  ["purity_boost 0.7, gamut_strength 0.6", { purity: 0.7, gamut_strength: 0.6 }],
  ["combined: tone and saturation", { highlight_gain: 1.3, shadow_lift: 1.3, ucs: 0.4, saturation_boost: 0.3, gamut_strength: 0.4, highlight_corr: 0.3 }],
  ["combined: look, roll-off, contrast", { color_look: 3, look_opacity: 0.7, use_rolloff: 0.6, contrast: 1.1, saturation_boost: -0.3 }],
  ["combined: gamut and purity", { gamut_strength: 1, purity: 0.5, thc: 0.05, thm: 0.05, thy: 0.05, limc: 0.5, limm: 0.5, limy: 0.5, saturation_boost: 0.5, ucs: -0.4 }],
  ["combined: tone curve controls", { highlight_gain: 0.6, shadow_lift: 0.5, contrast: 0.9, use_rolloff: 1, highlight_corr: -0.4 }],
  ["combined: sRGB look", { color_space: 0, color_look: 5, look_opacity: 0.8, gamut_strength: 0.3, purity: 0.2, highlight_corr: 0.5 }],
  ["combined: everything", { highlight_gain: 1.5, shadow_lift: 0.7, ucs: 0.5, saturation_boost: 0.6, gamut_strength: 0.8, highlight_corr: -0.6, color_space: 1, color_look: 7, look_opacity: 0.5, use_rolloff: 0.8, contrast: 1.15, purity: 0.4, ...GAMUT }],
];
const postprocessCases = [];
for (const mode of [0, 1, 2, 3]) {
  for (const [name, over] of SETTINGS) {
    const p = defaults(mode, over);
    const { nodes: _nodes, type: _type, ...params } = p;
    const entry = { name, mode, params };
    postprocessCases.push(entry);
    both((script, flavour) => {
      script.add("RESET");
      script.add("W none");
      script.add(pCommand(p), (committed) => (entry[flavour] = { committed }));
      script.add(inputsCommand(POSTPROCESS_INPUTS));
      script.add("PP", (out) => (entry[flavour].none = out));
      script.add(PROFILE_CMD);
      script.add("PP", (out) => (entry[flavour].rec2020 = out));
    });
  }
}

// d) process_lut and process_fusion on synthetic images
const IMAGES = { "64x48": [64, 48], "300x200": [300, 200], "480x400": [480, 400] };
const imageInfo = {};
for (const [key, [w, h]] of Object.entries(IMAGES)) {
  const px = syntheticImage(w, h);
  const file = join(build, `image-${key}.f32`);
  writeFileSync(file, Buffer.from(px.buffer, px.byteOffset, px.byteLength));
  imageInfo[key] = { width: w, height: h, hash: imageHash(px), file, name: `image-${key}.f32` };
}
const imageCases = [];
const BASE = { fusion: 2, stops: 1, bias: 0, curve: "identity", preserve: 0, mode: 0 };
const CURVE_FOR = { identity: { nodes: IDENTITY3, type: SPLINE.CUBIC }, "S-curve": { nodes: S_CURVE, type: SPLINE.HERMITE } };
function addImage(size, rad, spec, { full = false, profile = "rec2020" } = {}) {
  const s = { ...BASE, ...spec };
  const p = defaults(s.mode, { ...CURVE_FOR[s.curve], fusion: s.fusion, stops: s.stops, bias: s.bias, preserve: s.preserve });
  const [w, h] = IMAGES[size];
  const entry = { kind: s.fusion ? "fusion" : "lut", size, rad, profile, curve: s.curve, fusion: s.fusion, stops: s.stops, bias: s.bias, preserve: s.preserve, mode: s.mode, full };
  imageCases.push(entry);
  both((script, flavour) => {
    script.add("RESET");
    script.add(profile === "none" ? "W none" : PROFILE_CMD);
    script.add(pCommand(p));
    const stride = size === "64x48" ? 53 : 997;
    script.add(`IMG ${imageInfo[size].name} ${w} ${h} ${rad} ${full && flavour === "float" ? 1 : 0} ${stride}`, (r) => (entry[flavour] = r));
  });
}
// every combination at 64x48 (checksums and a sample), the single-factor sweeps around the base in full
const SWEEP = [{}, { fusion: 1 }, { stops: 0.5 }, { stops: 2 }, { bias: -1 }, { bias: 1 }, { curve: "S-curve" }, { preserve: 1 }];
const SWEEP3 = [{}, { fusion: 1 }, { curve: "S-curve" }, { stops: 2 }];
const specKey = (o) => {
  const s = { ...BASE, ...o };
  return [s.fusion, s.stops, s.bias, s.curve, s.preserve, s.mode].join();
};
const fullKeys = new Set([...SWEEP.map((o) => specKey(o)), ...SWEEP3.map((o) => specKey({ ...o, mode: 3 }))]);
for (const fusion of [1, 2])
  for (const stops of [0.5, 1, 2])
    for (const bias of [-1, 0, 1])
      for (const curve of ["identity", "S-curve"])
        for (const preserve of [0, 1])
          for (const mode of [0, 3]) {
            const spec = { fusion, stops, bias, curve, preserve, mode };
            addImage("64x48", 256, spec, { full: fullKeys.has(specKey(spec)) });
          }
addImage("64x48", 26, {}, { full: true });
addImage("64x48", 26, { mode: 3 });
addImage("64x48", 26, { curve: "S-curve", preserve: 1, fusion: 1, bias: 1 });
addImage("64x48", 256, {}, { profile: "none" });
addImage("64x48", 256, { mode: 3 }, { profile: "none" });
for (const [curve, preserve, mode, full] of [["identity", 0, 0, true], ["identity", 0, 3, false], ["S-curve", 1, 0, false], ["identity", 1, 3, false]]) {
  addImage("64x48", 256, { fusion: 0, curve, preserve, mode }, { full });
}
for (const [curve, preserve, mode] of [["identity", 0, 1], ["identity", 0, 2], ["S-curve", 1, 3], ["S-curve", 0, 0], ["identity", 2, 3], ["identity", 1, 1]]) {
  addImage("64x48", 256, { fusion: 0, curve, preserve, mode });
}
// 300x200: a thinner set, sample and checksum only
for (const rad of [256, 26]) {
  addImage("300x200", rad, {});
  addImage("300x200", rad, { mode: 3 });
}
addImage("300x200", 256, { fusion: 1 });
addImage("300x200", 256, { stops: 0.5, bias: 1 });
addImage("300x200", 256, { curve: "S-curve", preserve: 1 });
addImage("300x200", 256, { curve: "S-curve", mode: 3 });
addImage("300x200", 256, { fusion: 0, mode: 0 });
addImage("300x200", 256, { fusion: 0, curve: "S-curve", preserve: 1, mode: 3 });
// 480x400 is the smallest size here that reaches the full eight pyramid levels
addImage("480x400", 256, {});
addImage("480x400", 256, { mode: 3, fusion: 1 });
addImage("480x400", 26, { stops: 2, bias: -1 });

// e) _compute_curve_nodes_from_histogram and the histogram builder
const hist = (fn) => Array.from({ length: 256 }, (_, i) => Math.round(fn(i)));
const HISTOGRAMS = [
  ["empty", hist(() => 0)],
  ["dark", hist((i) => (i < 40 ? 1000 * Math.exp(-i / 8) : 0))],
  ["bright", hist((i) => (i > 200 ? 1000 * Math.exp(-(255 - i) / 8) : 0))],
  ["bimodal", hist((i) => 800 * Math.exp(-((i - 20) ** 2) / 50) + 600 * Math.exp(-((i - 230) ** 2) / 80))],
  ["single spike, mid", hist((i) => (i === 128 ? 5000 : 0))],
  ["single spike, 0", hist((i) => (i === 0 ? 5000 : 0))],
  ["single spike, 255", hist((i) => (i === 255 ? 5000 : 0))],
  ["uniform", hist(() => 100)],
  ["clumped at the top", hist((i) => (i >= 253 ? 3000 : 0))],
  ["ramp", hist((i) => i)],
];
const histogramNodes = [];
for (const mode of [0, 3]) {
  for (const highKey of [0, 1]) {
    for (const [name, bins] of HISTOGRAMS) {
      const entry = { name, mode, highKey: !!highKey };
      histogramNodes.push(entry);
      both((script, flavour) => script.add(`HIST ${mode} ${highKey} ${bins.join(" ")}`, (n) => (entry[flavour] = n)));
    }
  }
}
const RGBA8 = [
  ["black, 4x2", 4, 2, () => [0, 0, 0, 255]],
  ["white, 4x2", 4, 2, () => [255, 255, 255, 255]],
  ["grey 128, 4x4", 4, 4, () => [128, 128, 128, 255]],
  ["horizontal ramp, 16x2", 16, 2, (i) => { const v = (i % 16) * 17; return [v, v, v, 255]; }],
  ["saturated colours, 6x1", 6, 1, (i) => [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 0], [0, 255, 255], [255, 0, 255]][i].concat(255)],
  ["striped, 8x8", 8, 8, (i) => { const v = (i * 37 + (i >> 3) * 11) & 255; return [v, 255 - v, (v * 3) & 255, 255]; }],
];
const histogramBuilder = [];
for (const [name, w, h, f] of RGBA8) {
  const bytes = Array.from({ length: w * h }, (_, i) => f(i)).flat();
  const entry = { name, width: w, height: h, rgba: bytes.map((b) => b.toString(16).padStart(2, "0")).join("") };
  histogramBuilder.push(entry);
  both((script, flavour) => script.add(`HB ${w} ${h} ${entry.rgba}`, (r) => (entry[flavour] = r)));
}

// the histogram nodes over many random histograms: spec section 7.11 worries about duplicate or clamped x
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261127);
const FUZZ_COUNT = 400;
const fuzz = { count: 0, minGap: Infinity, maxX: -Infinity, minX: Infinity, notIncreasing: 0, nonFinite: 0 };
for (let n = 0; n < FUZZ_COUNT; n++) {
  const bumps = 1 + Math.floor(rand() * 3);
  const spec = Array.from({ length: bumps }, () => ({ at: Math.floor(rand() * 256), w: rand() < 0.3 ? 0.3 : 1 + rand() * 40, h: 50 + rand() * 5000 }));
  const bins = hist((i) => spec.reduce((acc, b) => acc + b.h * Math.exp(-((i - b.at) ** 2) / (2 * b.w * b.w)), 0));
  for (const mode of [0, 3])
    for (const highKey of [0, 1])
      both((script, flavour) =>
        script.add(`HIST ${mode} ${highKey} ${bins.join(" ")}`, (nodes) => {
          if (flavour !== "float") return;
          fuzz.count++;
          for (let k = 0; k < nodes.length; k++) {
            const x = nodes[k][0];
            if (x === null || nodes[k][1] === null) fuzz.nonFinite++;
            fuzz.maxX = Math.max(fuzz.maxX, k < nodes.length - 1 ? x : -Infinity);
            fuzz.minX = Math.min(fuzz.minX, k > 0 ? x : Infinity);
            if (k) {
              fuzz.minGap = Math.min(fuzz.minGap, x - nodes[k - 1][0]);
              if (!(x > nodes[k - 1][0])) fuzz.notIncreasing++;
            }
          }
        }),
      );
}

// f) _check_camera and _match
const CAMERAS = [
  ["NIKON CORPORATION", "NIKON D750", "Nikon", "D750"],
  ["NIKON CORPORATION", "NIKON D7000", "Nikon", "D7000"],
  ["NIKON CORPORATION", "NIKON D7200", "Nikon", "D7200"],
  ["NIKON CORPORATION", "NIKON D7500", "Nikon", "D7500"],
  ["NIKON CORPORATION", "NIKON D5100", "Nikon", "D5100"],
  ["NIKON CORPORATION", "NIKON D90", "Nikon", "D90"],
  ["NIKON CORPORATION", "NIKON D800", "Nikon", "D800"],
  ["NIKON", "NIKON D800", "Nikon", "D800"],
  ["NIKON CORPORATION", "NIKON D3300", "Nikon", "D3300"],
  ["Canon", "Canon EOS 6D", "Canon", "EOS 6D"],
  ["Canon", "Canon EOS 5D Mark II", "Canon", "EOS 5D Mark II"],
  ["Canon", "Canon EOS 5D Mark III", "Canon", "EOS 5D Mark III"],
  ["Canon", "Canon EOS 80D", "Canon", "EOS 80D"],
  ["SONY", "ILCE-7M3", "Sony", "ILCE-7M3"],
  ["SONY", "DSC-RX100M2", "Sony", "DSC-RX100M2"],
  ["OLYMPUS CORPORATION", "E-M1", "Olympus", "E-M1"],
  ["OLYMPUS IMAGING CORP.", "E-M5", "Olympus", "E-M5"],
  ["OLYMPUS CORPORATION    ", "E-M10MarkII     ", "Olympus", "E-M10 Mark II"],
  ["FUJIFILM", "X100S", "Fujifilm", "X100S"],
  ["FUJIFILM", "X100T", "Fujifilm", "X100T"],
  ["FUJIFILM", "X-T3", "Fujifilm", "X-T3"],
  ["PENTAX", "PENTAX K-5", "Pentax", "K-5"],
  ["PENTAX Corporation", "PENTAX K-5", "Pentax", "K-5"],
  ["RICOH IMAGING COMPANY, LTD.", "PENTAX K-3", "Ricoh", "K-3"],
  ["Panasonic", "DMC-GH4", "Panasonic", "DMC-GH4"],
  ["LEICA CAMERA AG", "LEICA Q (Typ 116)", "Leica", "Q"],
  ["Leica Camera AG", "M10", "Leica", "M10"],
  ["SAMSUNG", "NX1", "Samsung", "NX1"],
  ["KONICA MINOLTA", "DiMAGE A2", "Minolta", "DiMAGE A2"],
  ["MINOLTA CO.,LTD", "DYNAX 7D", "Minolta", "Dynax 7D"],
  ["EASTMAN KODAK COMPANY", "KODAK EASYSHARE Z981", "Kodak", "EasyShare Z981"],
  ["Nokia", "Lumia 1020", "Nokia", "Lumia 1020"],
  ["Hasselblad", "X1D-50c", "Hasselblad", "X1D-50c"],
  ["nikon corporation", "nikon d750", "nikon", "d750"],
  ["nikon corporation", "nikon d7000", "Nikon", "D7000"],
  ["canon", "canon eos 6d", "canon", "eos 6d"],
  ["sony", "ilce-7m3", "sony", "ilce-7m3"],
  ["fujifilm", "x100s", "fujifilm", "x100s"],
  ["olympus corporation", "e-m1", "olympus", "e-m1"],
  ["", "", "", ""],
  ["Canon", "", "", ""],
  ["", "", "Canon", "EOS 6D"],
  ["", "NIKON D750", "", ""],
];
const cameraCases = [];
for (const c of CAMERAS) {
  const entry = { exifMaker: c[0], exifModel: c[1], cameraMaker: c[2], cameraAlias: c[3], maker: undefined, camera: undefined };
  cameraCases.push(entry);
  for (const [table, key] of [[0, "maker"], [1, "camera"]]) {
    both((script, flavour) => {
      if (flavour === "float") script.add(`CAM ${table} ${c.join("|")}`, (r) => (entry[key] = r));
      else script.add(`CAM ${table} ${c.join("|")}`);
    });
  }
}
const MATCHES = [
  ["NIKON CORPORATION", "NIKON"], ["NIKON CORPORATION", "NIKON CORPORATION"], ["nikon corporation", "NIKON"], ["NIKON", "NIKON CORPORATION"],
  ["Canon EOS 5D Mark III", "EOS 5D Mark%"], ["EOS 5D Mark III", "EOS 5D Mark%"], ["EOS 5D Mark", "EOS 5D Mark%"], ["EOS 5D Mar", "EOS 5D Mark%"],
  ["NIKON D800", "%D____%"], ["D800", "%D____%"], ["E-M1", "E-M%"], ["E-M10MarkII     ", "E-M10MarkII     "], ["E-M10MarkII", "E-M10MarkII     "],
  ["anything", ""], ["", ""], ["", "a"], ["xabc", "abc"], ["abc", "a%"], ["xyz", "a%"], ["a.c", "a_c"], ["abc", "a_c"], ["abcd", "a_c"], ["ac", "a_c"],
  ["Canon", "Canon%"], ["Canon", "Cano%n"], ["aaa", "a%a"], ["", "%"], ["abc", "%abc"],
];
const matchCases = MATCHES.map(([value, pattern]) => ({ value, pattern }));
for (const m of matchCases) both((script, flavour) => script.add(`MATCH ${m.value}|${m.pattern}`, (r) => (flavour === "float" ? (m.result = r) : undefined)));

// the preset tables
let presets;
both((script, flavour) => script.add("PRESETS", (r) => (flavour === "float" ? (presets = r) : undefined)));

// ---------------------------------------------------------------- run

RUN.float.run(EXES.float);
RUN.double.run(EXES.double);

// ---------------------------------------------------------------- assemble

const rounded = (v) => deepRound(v);

const splines = splineCases.map((e) => {
  const diff = [];
  e.float.table.forEach((v, i) => {
    if (e.double.table[i] !== v) diff.push([e.indices[i], v, e.double.table[i]]);
  });
  return {
    name: e.name,
    type: e.type,
    nodes: e.nodes,
    interpolateSetOk: e.float.set.ok,
    interpolateSetOkDouble: e.double.set.ok,
    recommitSame: JSON.stringify(e.float.table) === JSON.stringify(e.float.recommit) && JSON.stringify(e.double.table) === JSON.stringify(e.double.recommit),
    indices: e.indices,
    table: e.float.table,
    tableDoubleDiffers: diff,
    coeffs: { float: e.float.coeffs, double: rounded(e.double.coeffs) },
    values: { float: e.float.values, double: rounded(e.double.values) },
  };
});

const applyCurve = applyCurveCases.map((e) => ({
  curve: e.curve, profile: e.profile, norm: e.norm, normName: e.normName, mul: e.mul, float: e.float, double: rounded(e.double),
}));

const postprocess = postprocessCases.map((e) => ({
  name: e.name,
  mode: e.mode,
  params: e.params,
  committed: { float: e.float.committed, double: rounded(e.double.committed) },
  none: { float: e.float.none, double: rounded(e.double.none) },
  rec2020: { float: e.float.rec2020, double: rounded(e.double.rec2020) },
}));

const images = imageCases.map((e) => {
  const { full, ...rest } = e;
  const f = e.float;
  return {
    ...rest,
    float: { ...f, full: undefined },
    ...(full ? { fullFloat: f.full } : {}),
    double: rounded(e.double),
  };
});
for (const im of images) {
  const { alphaOk, nan } = im.float;
  if (!alphaOk || nan) console.warn(`image case ${im.kind} ${im.size} ${JSON.stringify(im)}: alphaOk ${alphaOk}, ${nan} NaN`);
}

const fixtures = {
  schema: 1,
  upstream: {
    repo: "libre-dt-lab",
    clonePath: CLONE,
    moduleCommit,
    cloneHead,
    files: Object.values(FILES),
    note: "src/iop/basecurve.c last changed by moduleCommit (checked against git when the clone has history)",
  },
  build: {
    compiler: compilerVersion,
    flags: "-O2 -ffp-contract=off -std=gnu11 -Wall (double build adds -DBASECURVE_DOUBLE)",
    float: "float build: upstream's own float arithmetic and libm (MinGW-w64 ucrt), the reference",
    double: "double build: #define float double, double libm, float literals without the f suffix; dt_fast_expf stays float32; values rounded to 12 significant digits",
  },
  profile: {
    method: "rec2020-d65-bradford-d50-s15f16",
    description:
      "Linear Rec.2020 as lcms2/ICC colorants: RGB->XYZ from primaries r(0.708,0.292) g(0.170,0.797) b(0.131,0.046) and white D65 (0.3127,0.3290); Bradford-adapted (M = [[0.8951,0.2664,-0.1614],[-0.7502,1.7135,0.0367],[0.0389,-0.0685,1.0296]]) to the PCS D50 (0.9642,1,0.8249); each element rounded to s15Fixed16 (round(v*65536)/65536). matrix_in is that matrix, row-major, XYZ = matrix_in * rgb, row 1 the luminance row. matrix_out is the double-precision inverse of matrix_in. The harness reads both into float fields as darktable does.",
    matrixIn: flat(PROFILE.matrixIn),
    matrixOut: flat(PROFILE.matrixOut),
    matrixInExact: flat(PROFILE.exact),
  },
  inputs: {
    postprocess: POSTPROCESS_INPUTS,
    applyCurve: APPLY_CURVE_INPUTS,
    curveValues: CURVE_INPUTS,
    images: Object.fromEntries(Object.entries(imageInfo).map(([k, v]) => [k, { width: v.width, height: v.height, hash: v.hash }])),
    greys: GREYS,
  },
  presets,
  match: matchCases,
  camera: cameraCases,
  splines,
  applyCurve,
  nonFinite: { inputs: nonFinite.inputs, cases: nonFinite.cases.map((c) => ({ what: c.what, float: c.float, double: rounded(c.double) })) },
  postprocess,
  images,
  histogramNodes: histogramNodes.map((e) => ({ name: e.name, mode: e.mode, highKey: e.highKey, float: e.float, double: rounded(e.double) })),
  histograms: HISTOGRAMS.map(([name, bins]) => ({ name, bins })),
  histogramFuzz: { seed: 20261127, histograms: FUZZ_COUNT, ...fuzz },
  sceneDefaults: (() => { const { nodes, type, ...d } = defaults(3); return { ...d, nodes, type, note: "effective scene defaults, spec 1.3, with preserve_colors NONE as the GUI forces; mode 3 shadow_lift 0, other modes 1" }; })(),
  histogramBuilder: histogramBuilder.map((e) => ({ name: e.name, width: e.width, height: e.height, rgba: e.rgba, ...e.float })),
};

const out = JSON.stringify(fixtures);
writeFileSync(join(here, "fixtures.json"), out);
const counts = {
  splines: splines.length, applyCurve: applyCurve.length, postprocess: postprocess.length, images: images.length,
  histogramNodes: histogramNodes.length, histogramBuilder: histogramBuilder.length, camera: cameraCases.length, match: matchCases.length,
};
console.log(`fixtures.json: ${(out.length / 1e6).toFixed(2)} MB, ${JSON.stringify(counts)}, module commit ${moduleCommit.slice(0, 9)}`);
