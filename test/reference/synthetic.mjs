// The synthetic images the reference fixtures run on. build.mjs hands them to
// the C harness as raw float32 files; the tests regenerate them from here, and
// the fixtures carry each image's hash so a drift in this file shows at once.
//
// A grey ramp from near black to 8, a smooth colour gradient, saturated
// patches that brighten downwards, and a bright highlight block (up to 12),
// RGBA with an alpha ramp so the pass-through is visible. Plain IEEE
// arithmetic rounded to float32 at the end: the same numbers on any machine.

const PATCHES = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 1, 0],
  [0, 1, 1],
  [1, 0, 1],
];

/** @returns {Float32Array} width * height * 4 */
export function syntheticImage(width, height) {
  const px = new Float32Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = width > 1 ? x / (width - 1) : 0;
      const v = height > 1 ? y / (height - 1) : 0;
      let r;
      let g;
      let b;
      if (v < 0.34) {
        r = g = b = 0.0002 + 8 * u * u * u;
      } else if (v < 0.67) {
        r = 0.02 + 1.3 * u * u;
        g = 0.65 * (1 - u) + 0.05;
        b = 0.1 + 3.2 * u * (1 - u);
      } else {
        const s = 0.05 + 0.95 * ((v - 0.67) / 0.33);
        const patch = PATCHES[Math.min(5, Math.floor(u * 6))];
        r = patch[0] * s;
        g = patch[1] * s;
        b = patch[2] * s;
      }
      if (x >= 0.7 * width && x < 0.9 * width && y >= 0.08 * height && y < 0.26 * height) {
        const t = (x - 0.7 * width) / (0.2 * width);
        r = 12 - 4 * t;
        g = 10 - 3 * t;
        b = 8 - 2 * t;
      }
      const k = (y * width + x) * 4;
      px[k] = r;
      px[k + 1] = g;
      px[k + 2] = b;
      px[k + 3] = 0.25 + 0.75 * u;
    }
  }
  return px;
}

/** FNV-1a over the float32 bytes, as 8 hex digits. */
export function imageHash(px) {
  const bytes = new Uint8Array(px.buffer, px.byteOffset, px.byteLength);
  let h = 0x811c9dc5;
  for (const byte of bytes) h = Math.imul(h ^ byte, 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}
