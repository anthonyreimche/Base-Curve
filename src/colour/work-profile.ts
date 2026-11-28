// Base Curve, a Safelight extension. GPL-3.0-or-later. See LICENSE.

// darktable's linear Rec.2020 working profile, the one the module reads
// through dt_ioppr_get_pipe_current_profile_info: its matrix_in (RGB → XYZ in
// the ICC D50 PCS, row 1 the luminance row) and matrix_out. The numbers are
// the oracle's (test/reference/fixtures.json, profile method
// rec2020-d65-bradford-d50-s15f16): primaries r(0.708, 0.292) g(0.170, 0.797)
// b(0.131, 0.046), white D65 (0.3127, 0.3290), Bradford-adapted to D50
// (0.9642, 1, 0.8249) and each element stored as s15Fixed16, as the colorant
// tags of darktable's profile hold them; matrix_out is the double inverse.
// The port and the oracle share these values, so every difference between
// them is the code's.

import type { Mat3 } from "./mat3";

export interface WorkProfile {
  /** RGB → XYZ (D50), row-major. */
  readonly matrixIn: Mat3;
  /** XYZ (D50) → RGB, row-major. */
  readonly matrixOut: Mat3;
}

export const WORK_PROFILE: WorkProfile = {
  matrixIn: [
    0.6734771728515625, 0.1656646728515625, 0.1250457763671875,
    0.2790374755859375, 0.6753387451171875, 0.0456085205078125,
    -0.0019378662109375, 0.0299835205078125, 0.796844482421875,
  ],
  matrixOut: [
    1.6472297314226059, -0.3935990730682287, -0.23596530235546934,
    -0.682610015935486, 1.6476177537428243, 0.012815664177051921,
    0.0296910661637605, -0.06295346728168807, 1.2538939455879312,
  ],
};
