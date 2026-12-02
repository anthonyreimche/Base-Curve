import { describe, expect, it } from "vitest";
import { jzazbzToXyz, xyzToJzazbz } from "../src/colour/jzazbz";
import { apply, IDENTITY, mul, towardIdentity, type Mat3, type Vec3 } from "../src/colour/mat3";
import { acesHill, acesNarkowicz, oklabToRgb, rgbToOklab } from "../src/colour/oklab";
import { REC2020_TO_REC709, REC709_TO_REC2020 } from "../src/colour/profiles";
import { WORK_PROFILE } from "../src/colour/work-profile";
import raw from "./reference/fixtures.json";

const fx = raw as unknown as { profile: { method: string; matrixIn: number[]; matrixOut: number[] } };

describe("the work profile", () => {
  // The port and the oracle must share these numbers to the bit (design A4).
  it("is the oracle's rec2020-d65-bradford-d50-s15f16 matrices, exactly", () => {
    expect(fx.profile.method).toBe("rec2020-d65-bradford-d50-s15f16");
    expect([...WORK_PROFILE.matrixIn]).toEqual(fx.profile.matrixIn);
    expect([...WORK_PROFILE.matrixOut]).toEqual(fx.profile.matrixOut);
  });

  it("holds each matrix_in element as a float, as darktable stores it", () => {
    for (const v of WORK_PROFILE.matrixIn) expect(Math.fround(v)).toBe(v);
  });
});

describe("the way in and out", () => {
  // The plain D65 conversion (ITU-R BT.2087), which PTM's profiles reduce to.
  it("is Rec.709 to Rec.2020 and back", () => {
    const want = [0.6274, 0.3293, 0.0433, 0.0691, 0.9195, 0.0114, 0.0164, 0.088, 0.8956];
    REC709_TO_REC2020.forEach((v, i) => expect(v).toBeCloseTo(want[i], 3));
    for (let r = 0; r < 3; r++) expect(REC709_TO_REC2020[r * 3] + REC709_TO_REC2020[r * 3 + 1] + REC709_TO_REC2020[r * 3 + 2]).toBeCloseTo(1, 4);
    mul(REC2020_TO_REC709, REC709_TO_REC2020).forEach((v, i) => expect(v).toBeCloseTo(i % 4 === 0 ? 1 : 0, 12));
  });
});

describe("a matrix toward the identity", () => {
  const m: Mat3 = [1.2, -0.1, 0.05, 0.02, 0.9, 0.3, -0.4, 0.15, 1.1];
  it("is the identity at 0, the matrix at 1 and their midpoint at 0.5", () => {
    towardIdentity(m, 0).forEach((v, i) => expect(v).toBeCloseTo(IDENTITY[i], 15));
    towardIdentity(m, 1).forEach((v, i) => expect(v).toBeCloseTo(m[i], 15));
    towardIdentity(m, 0.5).forEach((v, i) => expect(v).toBeCloseTo((IDENTITY[i] + m[i]) / 2, 15));
  });
});

describe("JzAzBz and Oklab", () => {
  it("round-trips", () => {
    for (const xyz of [[0.2, 0.18, 0.15], [0.9, 1, 0.8], [0.05, 0.02, 0.4]] as Vec3[]) {
      const back = jzazbzToXyz(xyzToJzazbz([xyz[0] * 400, xyz[1] * 400, xyz[2] * 400]));
      back.forEach((v, i) => expect(v / 400).toBeCloseTo(xyz[i], 9));
    }
    for (const rgb of [[0.18, 0.18, 0.18], [0.7, 0.2, 0.1], [0.05, 0.3, 0.6]] as Vec3[]) {
      oklabToRgb(rgbToOklab(rgb)).forEach((v, i) => expect(v).toBeCloseTo(rgb[i], 6));
    }
  });

  it("gives Oklab's achromatic axis for grey", () => {
    const lab = rgbToOklab([0.18, 0.18, 0.18]);
    expect(lab[0]).toBeCloseTo(Math.cbrt(0.18), 4);
    expect(Math.hypot(lab[1], lab[2])).toBeLessThan(1e-4);
    expect(apply(REC709_TO_REC2020, [0.18, 0.18, 0.18])[1]).toBeCloseTo(0.18, 6);
  });

  it("clamps the ACES fits into [0, 1] and lets NaN through, as glib's CLAMP does", () => {
    expect(acesNarkowicz(100)).toBe(1);
    expect(acesHill(0)).toBe(0);
    expect(acesHill(Number.NaN)).toBeNaN();
  });
});
