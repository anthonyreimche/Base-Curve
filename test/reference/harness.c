/*
    Reference harness for Base Curve. build.mjs compiles it with sections of
    libre-dt-lab's src/iop/basecurve.c and its helpers copied verbatim
    (core.c, behind a small shim for darktable's types and macros), so the
    expected values come from upstream's own code, compiled as C.

    It is built twice: as upstream runs, in floats (the reference), and with
    BASECURVE_DOUBLE, where every float of the copied code is a double, its
    libm calls are the double ones and its float literals lose their f suffix
    (build.mjs does that to the copy). The float build gives darktable's own
    numbers; the double build shows a transcription is exact where float
    rounding is all that tells two answers apart. dt_fast_expf is the one
    exception: it is a bit trick on a 32-bit float, so fastexp.c is compiled
    before the redefinition and stays float in both builds.

    This file is part of the Base Curve extension for Safelight.
    Copyright (C) 2020-2026 darktable developers. GPL-3.0-or-later.

    One command per line on stdin, one JSON value per command on stdout:
      RESET                          drop the committed data
      W none                         no work profile (has_work_profile = 0)
      W mat <9 matrix_in> <9 matrix_out>
                                     work profile, matrix_in/out row-major as
                                     darktable stores them (RGB->XYZ, XYZ->RGB)
      P <nodes> <type> <x y>*nodes <fusion> <stops> <bias> <preserve> <mode>
        <shadow_lift> <highlight_gain> <ucs> <saturation_boost>
        <gamut_strength> <highlight_corr> <color_space> <color_look>
        <look_opacity> <use_rolloff> <contrast> <purity>
        <thr c m y> <lim c m y>      set the params and run commit_params
      X                              print the committed data
      TBL <n> <index>*n              LUT entries, as integers over 65536
      CRV <n> <value>*n              apply_legacy_curve over grey values
      IN <n> <r g b>*n               the input triples for AC and PP
      AC <norm|-1> <mul>             apply_curve (apply_legacy_curve if -1)
      PP                             apply_postprocess
      IMG <file> <w> <h> <rad> <full> <stride>
                                     process() over a float32 RGBA file
      HIST <mode> <high_key> <256 bins>   _compute_curve_nodes_from_histogram
      HB <w> <h> <hex RGBA8>         _compute_histogram_from_thumbnail
      CAM <table> a|b|c|d            _check_camera, table 0 maker, 1 camera
      MATCH value|pattern            _match
      PRESETS                        both preset tables
      SPL <type> <n> <x y>*n         interpolate_set status for the nodes
*/

/* Every system header first: the double build's macros must not reach them. */
#include <ctype.h>
#include <float.h>
#include <math.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "fastexp.c"

#ifdef BASECURVE_DOUBLE
#define float double
#define powf pow
#define fmaxf fmax
#define fminf fmin
#define fabsf fabs
#define sqrtf sqrt
#define expf exp
#define logf log
#define exp2f exp2
#define hypotf hypot
#define cbrtf cbrt
#define cosf cos
#define sinf sin
#define ceilf ceil
#define OUT "%.17g"
#define IMGOUT "%.12g"
#else
#define OUT "%.9g"
#define IMGOUT "%.7g"
#endif

#include "core.c"

static dt_iop_module_t module;
static dt_dev_pixelpipe_t pipe;
static dt_iop_basecurve_data_t data;
static dt_dev_pixelpipe_iop_t piece = { &data, &pipe, 1.0, 4 };
static dt_iop_basecurve_params_t params;
static dt_iop_order_iccprofile_info_t profile;

static float *inputs = NULL;
static int ninputs = 0;

static char *line = NULL;
static char *cursor = NULL;

static void die(const char *what)
{
  fprintf(stderr, "harness: %s (line: %.80s)\n", what, line);
  exit(1);
}

static const char *next_token(void)
{
  while(*cursor && isspace((unsigned char)*cursor)) cursor++;
  if(!*cursor) die("missing token");
  const char *start = cursor;
  while(*cursor && !isspace((unsigned char)*cursor)) cursor++;
  if(*cursor) *cursor++ = 0;
  return start;
}

static double read_number(void) { return strtod(next_token(), NULL); }
static int read_int(void) { return (int)strtol(next_token(), NULL, 10); }

static void pn(const double v)
{
  if(isnan(v)) printf("null");
  else if(isinf(v)) printf(v > 0 ? "\"Infinity\"" : "\"-Infinity\"");
  else printf(OUT, v);
}

static void pnimg(const double v)
{
  if(isnan(v)) printf("null");
  else if(isinf(v)) printf(v > 0 ? "\"Infinity\"" : "\"-Infinity\"");
  else printf(IMGOUT, v);
}

static void parray(const float *v, const size_t n)
{
  printf("[");
  for(size_t i = 0; i < n; i++)
  {
    if(i) printf(",");
    pn(v[i]);
  }
  printf("]");
}

static void pstring(const char *s)
{
  printf("\"");
  for(; *s; s++)
  {
    if(*s == '"' || *s == '\\') printf("\\%c", *s);
    else printf("%c", *s);
  }
  printf("\"");
}

/* darktable's profile infos keep both orientations of both matrices. */
static void transpose(const dt_colormatrix_t m, dt_colormatrix_t t)
{
  memset(t, 0, sizeof(dt_colormatrix_t));
  for(int r = 0; r < 3; r++)
    for(int c = 0; c < 3; c++) t[c][r] = m[r][c];
}

static const dt_iop_order_iccprofile_info_t *profile_ptr(void) { return harness_profile; }

static gboolean has_work_profile(void)
{
  const dt_iop_order_iccprofile_info_t *p = harness_profile;
  return (p != NULL) && dt_is_valid_colormatrix(p->matrix_in[0][0]);
}

static void load_params(void)
{
  memset(&params, 0, sizeof(params));
  params.basecurve_nodes[0] = read_int();
  params.basecurve_type[0] = read_int();
  for(int k = 0; k < params.basecurve_nodes[0]; k++)
  {
    params.basecurve[0][k].x = read_number();
    params.basecurve[0][k].y = read_number();
  }
  params.exposure_fusion = read_int();
  params.exposure_stops = read_number();
  params.exposure_bias = read_number();
  params.preserve_colors = (dt_iop_rgb_norms_t)read_int();
  params.workflow_mode = read_int();
  params.shadow_lift = read_number();
  params.highlight_gain = read_number();
  params.ucs_saturation_balance = read_number();
  params.saturation_boost = read_number();
  params.gamut_strength = read_number();
  params.highlight_corr = read_number();
  params.color_space = read_int();
  params.color_look = read_int();
  params.look_opacity = read_number();
  params.use_rolloff = read_number();
  params.contrast_brilliance_power = read_number();
  params.purity_boost = read_number();
  params.gamut_threshold_c = read_number();
  params.gamut_threshold_m = read_number();
  params.gamut_threshold_y = read_number();
  params.gamut_limit_c = read_number();
  params.gamut_limit_m = read_number();
  params.gamut_limit_y = read_number();
}

static void print_data(void)
{
  const dt_iop_basecurve_data_t *d = &data;
  printf("{\"type\":%d,\"nodes\":%d,\"fusion\":%d,\"stops\":", d->basecurve_type, d->basecurve_nodes, d->exposure_fusion);
  pn(d->exposure_stops);
  printf(",\"bias\":");
  pn(d->exposure_bias);
  printf(",\"preserve\":%d,\"mode\":%d", d->preserve_colors, d->workflow_mode);
#define FIELD(name, value) printf(",\"" name "\":"), pn(value)
  FIELD("shadow_lift", d->shadow_lift);
  FIELD("highlight_gain", d->highlight_gain);
  FIELD("ucs", d->ucs_saturation_balance);
  FIELD("saturation_boost", d->saturation_boost);
  FIELD("gamut_strength", d->gamut_strength);
  FIELD("highlight_corr", d->highlight_corr);
  printf(",\"color_space\":%d,\"color_look\":%d", d->color_space, d->color_look);
  FIELD("look_opacity", d->look_opacity);
  FIELD("use_rolloff", d->use_rolloff);
  FIELD("contrast", d->contrast_brilliance_power);
  FIELD("purity", d->purity_boost);
  FIELD("thc", d->gamut_threshold_c);
  FIELD("thm", d->gamut_threshold_m);
  FIELD("thy", d->gamut_threshold_y);
  FIELD("limc", d->gamut_limit_c);
  FIELD("limm", d->gamut_limit_m);
  FIELD("limy", d->gamut_limit_y);
#undef FIELD
  printf(",\"coeffs\":");
  parray(d->unbounded_coeffs, 3);
  printf("}");
}

static void print_node_list(const dt_iop_basecurve_node_t *nodes, const int n)
{
  printf("[");
  for(int k = 0; k < n; k++)
  {
    if(k) printf(",");
    printf("[");
    pn(nodes[k].x);
    printf(",");
    pn(nodes[k].y);
    printf("]");
  }
  printf("]");
}

static void print_presets(const basecurve_preset_t *presets, const int count)
{
  printf("[");
  for(int k = 0; k < count; k++)
  {
    const basecurve_preset_t *p = &presets[k];
    if(k) printf(",");
    printf("{\"name\":");
    pstring(p->name);
    printf(",\"maker\":");
    pstring(p->maker);
    printf(",\"model\":");
    pstring(p->model);
    printf(",\"iso_min\":%d,\"filter\":%d,\"type\":%d,\"fusion\":%d,\"stops\":", p->iso_min, p->filter,
           p->params.basecurve_type[0], p->params.exposure_fusion);
    pn(p->params.exposure_stops);
    printf(",\"bias\":");
    pn(p->params.exposure_bias);
    printf(",\"preserve\":%d,\"mode\":%d,\"nodes\":", p->params.preserve_colors, p->params.workflow_mode);
    print_node_list(p->params.basecurve[0], p->params.basecurve_nodes[0]);
    printf("}");
  }
  printf("]");
}

/* The levels process_fusion will allocate: the rule of its allocation loop (bc:2245-2273), read back. */
static int derived_levels(const int wd, const int ht, const int rad)
{
  int levels = 8, w = wd, h = ht, step = 1;
  for(int k = 0; k < levels; k++)
  {
    w = (w - 1) / 2 + 1;
    h = (h - 1) / 2 + 1;
    step *= 2;
    if(step > rad || w < 4 || h < 4)
    {
      levels = k + 1;
      break;
    }
  }
  return levels;
}

static void run_image(const char *file, const int wd, const int ht, const int rad, const int full, const int stride)
{
  const size_t npix = (size_t)wd * ht;
  FILE *f = fopen(file, "rb");
  if(!f) die("cannot open image");
  uint32_t *raw = malloc(npix * 4 * sizeof(uint32_t));
  if(fread(raw, sizeof(uint32_t), npix * 4, f) != npix * 4) die("short image");
  fclose(f);
  float *in = calloc(npix * 4, sizeof(float));
  float *out = calloc(npix * 4, sizeof(float));
  for(size_t k = 0; k < npix * 4; k++)
  {
    f32 v;
    memcpy(&v, &raw[k], sizeof(v));
    in[k] = v;
  }
  free(raw);

  /* process() reads the pyramid depth off the scales: ceilf(256 * scale / iscale) is rad for scale = rad / 256. */
  dt_iop_roi_t roi = { 0, 0, wd, ht, (float)rad / 256.0f };
  piece.iscale = 1.0;
  process(&module, &piece, in, out, &roi, &roi);

  double sums[3] = { 0, 0, 0 };
  double mn = INFINITY, mx = -INFINITY;
  int alpha_ok = 1;
  size_t nans = 0;
  for(size_t k = 0; k < npix; k++)
  {
    if(out[4 * k + 3] != in[4 * k + 3]) alpha_ok = 0;
    for(int c = 0; c < 3; c++)
    {
      const double v = out[4 * k + c];
      if(isnan(v))
      {
        nans++;
        continue;
      }
      sums[c] += v;
      if(v < mn) mn = v;
      if(v > mx) mx = v;
    }
  }
  const int effective_rad = MIN(wd, (int)ceilf(256 * roi.scale / piece.iscale));
  printf("{\"alphaOk\":%s,\"nan\":%llu,\"rad\":%d,\"levels\":%d,\"sums\":[", alpha_ok ? "true" : "false", (unsigned long long)nans, effective_rad,
         data.exposure_fusion ? derived_levels(wd, ht, effective_rad) : 0);
  pn(sums[0]);
  printf(",");
  pn(sums[1]);
  printf(",");
  pn(sums[2]);
  printf("],\"min\":");
  pn(mn);
  printf(",\"max\":");
  pn(mx);
  printf(",\"stride\":%d,\"sample\":[", stride);
  int first = 1;
  for(size_t k = 0; k < npix; k += (size_t)stride)
    for(int c = 0; c < 3; c++)
    {
      if(!first) printf(",");
      first = 0;
      pnimg(out[4 * k + c]);
    }
  printf("]");
  if(full)
  {
    printf(",\"full\":[");
    for(size_t k = 0; k < npix; k++)
      for(int c = 0; c < 3; c++)
      {
        if(k || c) printf(",");
        pnimg(out[4 * k + c]);
      }
    printf("]");
  }
  printf("}");
  free(in);
  free(out);
}

static void split4(char *s, char *parts[4])
{
  for(int k = 0; k < 4; k++)
  {
    parts[k] = s;
    char *bar = strchr(s, '|');
    if(k < 3)
    {
      if(!bar) die("expected a|b|c|d");
      *bar = 0;
      s = bar + 1;
    }
  }
}

int main(void)
{
  line = malloc(1 << 22);
  setvbuf(stdout, NULL, _IOFBF, 1 << 20);
  while(fgets(line, 1 << 22, stdin))
  {
    size_t len = strlen(line);
    while(len && (line[len - 1] == '\n' || line[len - 1] == '\r')) line[--len] = 0;
    if(!len) continue;
    cursor = line;
    const char *cmd = next_token();

    if(!strcmp(cmd, "RESET"))
    {
      if(data.curve) dt_draw_curve_destroy(data.curve);
      memset(&data, 0, sizeof(data));
      printf("0");
    }
    else if(!strcmp(cmd, "W"))
    {
      const char *kind = next_token();
      if(!strcmp(kind, "none"))
      {
        harness_profile = NULL;
      }
      else
      {
        memset(&profile, 0, sizeof(profile));
        for(int r = 0; r < 3; r++)
          for(int c = 0; c < 3; c++) profile.matrix_in[r][c] = read_number();
        for(int r = 0; r < 3; r++)
          for(int c = 0; c < 3; c++) profile.matrix_out[r][c] = read_number();
        transpose(profile.matrix_in, profile.matrix_in_transposed);
        transpose(profile.matrix_out, profile.matrix_out_transposed);
        profile.nonlinearlut = 0;
        harness_profile = &profile;
      }
      printf("0");
    }
    else if(!strcmp(cmd, "P"))
    {
      load_params();
      commit_params(&module, (dt_iop_params_t *)&params, &pipe, &piece);
      print_data();
    }
    else if(!strcmp(cmd, "X"))
    {
      print_data();
    }
    else if(!strcmp(cmd, "TBL"))
    {
      const int n = read_int();
      printf("[");
      for(int k = 0; k < n; k++)
      {
        const int i = read_int();
        printf("%s%ld", k ? "," : "", lround((double)data.table[i] * 65536.0));
      }
      printf("]");
    }
    else if(!strcmp(cmd, "CRV"))
    {
      const int n = read_int();
      float *in = calloc((size_t)4 * n, sizeof(float));
      float *out = calloc((size_t)4 * n, sizeof(float));
      for(int k = 0; k < n; k++)
      {
        const float v = read_number();
        in[4 * k] = in[4 * k + 1] = in[4 * k + 2] = v;
        in[4 * k + 3] = 1.0f;
      }
      apply_legacy_curve(in, out, n, 1, 1.0f, data.table, data.unbounded_coeffs);
      printf("[");
      for(int k = 0; k < n; k++)
      {
        if(k) printf(",");
        pn(out[4 * k]);
      }
      printf("]");
      free(in);
      free(out);
    }
    else if(!strcmp(cmd, "IN"))
    {
      ninputs = read_int();
      free(inputs);
      inputs = calloc((size_t)4 * ninputs, sizeof(float));
      for(int k = 0; k < ninputs; k++)
      {
        inputs[4 * k] = read_number();
        inputs[4 * k + 1] = read_number();
        inputs[4 * k + 2] = read_number();
        inputs[4 * k + 3] = 1.0f;
      }
      printf("0");
    }
    else if(!strcmp(cmd, "AC"))
    {
      const int norm = read_int();
      const float mul = read_number();
      float *out = calloc((size_t)4 * ninputs, sizeof(float));
      if(norm < 0)
        apply_legacy_curve(inputs, out, ninputs, 1, mul, data.table, data.unbounded_coeffs);
      else
        apply_curve(inputs, out, ninputs, 1, norm, mul, data.table, data.unbounded_coeffs, profile_ptr());
      printf("[");
      for(int k = 0; k < ninputs; k++)
        for(int c = 0; c < 3; c++)
        {
          if(k || c) printf(",");
          pn(out[4 * k + c]);
        }
      printf("]");
      free(out);
    }
    else if(!strcmp(cmd, "PP"))
    {
      float r_coeff_lum, g_coeff_lum, b_coeff_lum;
      harness_lum_coeffs(&data, &r_coeff_lum, &g_coeff_lum, &b_coeff_lum);
      printf("[");
      for(int k = 0; k < ninputs; k++)
      {
        float rgb[4] = { inputs[4 * k], inputs[4 * k + 1], inputs[4 * k + 2], 1.0f };
        apply_postprocess(rgb, &data, profile_ptr(), has_work_profile(), r_coeff_lum, g_coeff_lum, b_coeff_lum);
        for(int c = 0; c < 3; c++)
        {
          if(k || c) printf(",");
          pn(rgb[c]);
        }
      }
      printf("]");
    }
    else if(!strcmp(cmd, "IMG"))
    {
      const char *file = next_token();
      const int wd = read_int(), ht = read_int(), rad = read_int(), full = read_int(), stride = read_int();
      run_image(file, wd, ht, rad, full, stride);
    }
    else if(!strcmp(cmd, "HIST"))
    {
      const int mode = read_int();
      const int high_key = read_int();
      uint32_t hist[256];
      for(int k = 0; k < 256; k++) hist[k] = (uint32_t)read_number();
      dt_iop_basecurve_node_t nodes[7];
      for(int k = 0; k < 7; k++) nodes[k].x = nodes[k].y = -99.0f;
      _compute_curve_nodes_from_histogram(hist, nodes, mode, high_key);
      print_node_list(nodes, (mode >= 1 && mode <= 3) ? 5 : 7);
    }
    else if(!strcmp(cmd, "HB"))
    {
      const int wd = read_int(), ht = read_int();
      const char *hex = next_token();
      const size_t nbytes = (size_t)wd * ht * 4;
      if(strlen(hex) != nbytes * 2) die("hex length");
      uint8_t *buf = malloc(nbytes);
      for(size_t k = 0; k < nbytes; k++)
      {
        char pair[3] = { hex[2 * k], hex[2 * k + 1], 0 };
        buf[k] = (uint8_t)strtol(pair, NULL, 16);
      }
      uint32_t hist[256];
      _compute_histogram_from_thumbnail(buf, wd, ht, hist);
      printf("{\"total\":%u,\"bins\":[", (unsigned)((size_t)wd * ht));
      int first = 1;
      for(int k = 0; k < 256; k++)
        if(hist[k])
        {
          printf("%s[%d,%u]", first ? "" : ",", k, hist[k]);
          first = 0;
        }
      printf("]}");
      free(buf);
    }
    else if(!strcmp(cmd, "CAM"))
    {
      const int table = read_int();
      while(*cursor == ' ') cursor++;
      char *parts[4];
      split4(cursor, parts);
      const basecurve_preset_t *presets = table ? basecurve_camera_presets : basecurve_presets;
      const int count = table ? basecurve_camera_presets_cnt : basecurve_presets_cnt;
      dt_iop_basecurve_params_t d;
      memset(&d, 0, sizeof(d));
      const gboolean found = _check_camera(&d, parts[0], parts[1], parts[2], parts[3], presets, count);
      /* Which entry: the same table with every entry's exposure_fusion set to its index + 1,
         which _check_camera copies through untouched (it only rewrites fusion 0 / stops 0). */
      basecurve_preset_t *marked = malloc(sizeof(basecurve_preset_t) * count);
      memcpy(marked, presets, sizeof(basecurve_preset_t) * count);
      for(int k = 0; k < count; k++) marked[k].params.exposure_fusion = k + 1;
      dt_iop_basecurve_params_t d2;
      memset(&d2, 0, sizeof(d2));
      const gboolean found2 = _check_camera(&d2, parts[0], parts[1], parts[2], parts[3], marked, count);
      if(found != found2) die("marked table disagrees");
      const int index = found2 ? d2.exposure_fusion - 1 : -1;
      printf("{\"found\":%s,\"index\":%d,\"name\":", found ? "true" : "false", index);
      if(found) pstring(presets[index].name);
      else printf("null");
      printf(",\"fusion\":%d,\"stops\":", d.exposure_fusion);
      pn(d.exposure_stops);
      printf(",\"bias\":");
      pn(d.exposure_bias);
      printf(",\"nodes\":%d}", d.basecurve_nodes[0]);
      free(marked);
    }
    else if(!strcmp(cmd, "MATCH"))
    {
      while(*cursor == ' ') cursor++;
      char *bar = strchr(cursor, '|');
      if(!bar) die("expected value|pattern");
      *bar = 0;
      printf("%s", _match(cursor, bar + 1) ? "true" : "false");
    }
    else if(!strcmp(cmd, "PRESETS"))
    {
      printf("{\"maker\":");
      print_presets(basecurve_presets, basecurve_presets_cnt);
      printf(",\"camera\":");
      print_presets(basecurve_camera_presets, basecurve_camera_presets_cnt);
      printf("}");
    }
    else if(!strcmp(cmd, "SPL"))
    {
      const int type = read_int();
      const int n = read_int();
      float x[20], y[20];
      for(int k = 0; k < n; k++)
      {
        x[k] = read_number();
        y[k] = read_number();
      }
      float *ypp = interpolate_set(n, x, y, type);
      printf("{\"ok\":%s,\"coeffs\":", ypp ? "true" : "false");
      if(ypp) parray(ypp, type == MONOTONE_HERMITE ? n + 1 : n);
      else printf("null");
      printf("}");
      free(ypp);
    }
    else
    {
      die("unknown command");
    }
    printf("\n");
  }
  fflush(stdout);
  return 0;
}
