//#region src/colour/mat3.ts
var e = [
	1,
	0,
	0,
	0,
	1,
	0,
	0,
	0,
	1
];
function t(e, t) {
	let n = (n, r) => e[n * 3] * t[r] + e[n * 3 + 1] * t[3 + r] + e[n * 3 + 2] * t[6 + r];
	return [
		n(0, 0),
		n(0, 1),
		n(0, 2),
		n(1, 0),
		n(1, 1),
		n(1, 2),
		n(2, 0),
		n(2, 1),
		n(2, 2)
	];
}
function n(e, t) {
	return [
		e[0] * t[0] + e[1] * t[1] + e[2] * t[2],
		e[3] * t[0] + e[4] * t[1] + e[5] * t[2],
		e[6] * t[0] + e[7] * t[1] + e[8] * t[2]
	];
}
function r(e) {
	let [t, n, r, i, a, o, s, c, l] = e, u = a * l - o * c, d = -(i * l - o * s), f = i * c - a * s, p = t * u + n * d + r * f;
	return Math.abs(p) > 2 ** -52 * Math.hypot(t, n, r) * Math.hypot(i, a, o) * Math.hypot(s, c, l) ? [
		u / p,
		-(n * l - r * c) / p,
		(n * o - r * a) / p,
		d / p,
		(t * l - r * s) / p,
		-(t * o - r * i) / p,
		f / p,
		-(t * c - n * s) / p,
		(t * a - n * i) / p
	] : null;
}
function i(e) {
	let t = r(e);
	if (!t) throw Error("singular colour matrix");
	return t;
}
var a = (e) => [
	e[0],
	0,
	0,
	0,
	e[1],
	0,
	0,
	0,
	e[2]
], o = (e, t, n) => [
	e[0],
	t[0],
	n[0],
	e[1],
	t[1],
	n[1],
	e[2],
	t[2],
	n[2]
], s = (e) => [
	e[0],
	e[3],
	e[6],
	e[1],
	e[4],
	e[7],
	e[2],
	e[5],
	e[8]
], c = {
	x: .31271,
	y: .32902
}, l = [
	.9642,
	1,
	.8249
], u = [
	.8951,
	.2664,
	-.1614,
	-.7502,
	1.7135,
	.0367,
	.0389,
	-.0685,
	1.0296
], d = (e) => [
	e.x / e.y,
	1,
	(1 - e.x - e.y) / e.y
];
function f(e, r) {
	let s = o(d(e[0]), d(e[1]), d(e[2]));
	return t(s, a(n(i(s), r)));
}
function p(e, r) {
	let o = n(u, e), s = n(u, r);
	return t(t(i(u), a([
		s[0] / o[0],
		s[1] / o[1],
		s[2] / o[2]
	])), u);
}
var m = (e) => {
	let n = d(c);
	return t(p(n, l), f(e, n));
}, h = m([
	{
		x: .708,
		y: .292
	},
	{
		x: .17,
		y: .797
	},
	{
		x: .131,
		y: .046
	}
]), ee = m([
	{
		x: .64,
		y: .33
	},
	{
		x: .3,
		y: .6
	},
	{
		x: .15,
		y: .06
	}
]), g = t(i(h), ee), _ = i(g), v = {
	matrixIn: [
		.6734771728515625,
		.1656646728515625,
		.1250457763671875,
		.2790374755859375,
		.6753387451171875,
		.0456085205078125,
		-.0019378662109375,
		.0299835205078125,
		.796844482421875
	],
	matrixOut: [
		1.6472297314226059,
		-.3935990730682287,
		-.23596530235546934,
		-.682610015935486,
		1.6476177537428243,
		.012815664177051921,
		.0296910661637605,
		-.06295346728168807,
		1.2538939455879312
	]
};
//#endregion
//#region src/param-table.ts
function y(e) {
	return Object.entries(e).map(([e, t]) => t.type === "bool" ? {
		key: e,
		glslType: "bool",
		default: t.default,
		label: t.label
	} : {
		key: e,
		glslType: t.type,
		default: t.default,
		range: {
			min: t.min,
			max: t.max
		},
		label: t.label
	});
}
var b = (e, t) => {
	let n = Math.min(e.max, Math.max(e.min, t));
	return e.type === "int" ? Math.round(n) : n;
};
function x(e, t) {
	let n = {};
	for (let [r, i] of Object.entries(e)) {
		let e = t[r];
		n[r] = i.type === "bool" ? typeof e == "boolean" ? e : i.default : b(i, typeof e == "number" && Number.isFinite(e) ? e : i.default);
	}
	return n;
}
function S(e) {
	return x(e, {});
}
function C(e, t) {
	let n = [];
	for (let r in e) n.push({
		key: r,
		glslType: e[r],
		default: t[r]
	});
	return n;
}
function w(e, t) {
	let n = { ...t };
	for (let [r, i] of Object.entries(t)) {
		let t = e[r];
		t && t.type !== "bool" && typeof i == "number" && (Number.isNaN(i) ? delete n[r] : n[r] = b(t, i));
	}
	return n;
}
var T = (e, t) => Object.fromEntries(Object.entries(t).map(([t, n]) => [`${e}.${t}`, n]));
function te(e, t) {
	let n = `${e}.`, r = {};
	for (let [e, i] of Object.entries(t)) e.startsWith(n) && (typeof i == "number" || typeof i == "boolean") && (r[e.slice(n.length)] = i);
	return r;
}
var E = (e, t) => `n${e}${t}`, D = [
	[0, 0],
	[.5, .5],
	[1, 1]
];
function ne() {
	let e = {};
	for (let t = 0; t < 20; t++) {
		let n = D[t] ?? [0, 0];
		e[E(t, "x")] = {
			type: "float",
			default: n[0],
			min: 0,
			max: 1,
			label: `node ${t + 1} x`
		}, e[E(t, "y")] = {
			type: "float",
			default: n[1],
			min: 0,
			max: 1,
			label: `node ${t + 1} y`
		};
	}
	return e;
}
var re = ne(), O = {
	node_count: {
		type: "int",
		default: D.length,
		min: 0,
		max: 20,
		label: "nodes"
	},
	curve_type: {
		type: "int",
		default: 0,
		min: 0,
		max: 2,
		label: "curve type"
	},
	...re,
	exposure_fusion: {
		type: "int",
		default: 0,
		min: 0,
		max: 2,
		label: "fusion"
	},
	exposure_stops: {
		type: "float",
		default: 1,
		min: .01,
		max: 4,
		label: "exposure shift"
	},
	exposure_bias: {
		type: "float",
		default: 1,
		min: -1,
		max: 1,
		label: "exposure bias"
	},
	preserve_colors: {
		type: "int",
		default: 0,
		min: 0,
		max: 6,
		label: "preserve colours"
	},
	workflow_mode: {
		type: "int",
		default: 3,
		min: 0,
		max: 3,
		label: "workflow mode"
	},
	shadow_lift: {
		type: "float",
		default: 0,
		min: 0,
		max: 2,
		label: "shadow correction"
	},
	highlight_gain: {
		type: "float",
		default: 1,
		min: 0,
		max: 2,
		label: "highlight gain"
	},
	ucs_saturation_balance: {
		type: "float",
		default: .2,
		min: -.75,
		max: .75,
		label: "balance saturation ucs"
	},
	saturation_boost: {
		type: "float",
		default: 0,
		min: -1,
		max: 1,
		label: "saturation boost ucs"
	},
	gamut_strength: {
		type: "float",
		default: 0,
		min: 0,
		max: 1,
		label: "compression smoothness"
	},
	highlight_corr: {
		type: "float",
		default: 0,
		min: -1,
		max: 1,
		label: "highlight hue/sat"
	},
	color_space: {
		type: "int",
		default: 2,
		min: 0,
		max: 2,
		label: "colour space"
	},
	color_look: {
		type: "int",
		default: 0,
		min: 0,
		max: 10,
		label: "colour look"
	},
	look_opacity: {
		type: "float",
		default: 1,
		min: 0,
		max: 1,
		label: "look opacity"
	},
	use_rolloff: {
		type: "float",
		default: 0,
		min: 0,
		max: 1,
		label: "highlight roll-off"
	},
	contrast_brilliance_power: {
		type: "float",
		default: 1,
		min: .75,
		max: 1.25,
		label: "contrast"
	},
	purity_boost: {
		type: "float",
		default: 0,
		min: -.5,
		max: 1,
		label: "purity boost"
	},
	gamut_threshold_c: {
		type: "float",
		default: .15,
		min: 0,
		max: 1,
		label: "threshold cyan"
	},
	gamut_threshold_m: {
		type: "float",
		default: .15,
		min: 0,
		max: 1,
		label: "threshold magenta"
	},
	gamut_threshold_y: {
		type: "float",
		default: .15,
		min: 0,
		max: 1,
		label: "threshold yellow"
	},
	gamut_limit_c: {
		type: "float",
		default: .2,
		min: 0,
		max: 1,
		label: "limit cyan"
	},
	gamut_limit_m: {
		type: "float",
		default: .3,
		min: 0,
		max: 1,
		label: "limit magenta"
	},
	gamut_limit_y: {
		type: "float",
		default: .2,
		min: 0,
		max: 1,
		label: "limit yellow"
	}
}, k = S(O);
function A(e) {
	let t = [];
	for (let n = 0; n < e.node_count; n++) t.push([e[E(n, "x")], e[E(n, "y")]]);
	return t;
}
var j = [
	"display",
	"kinematic",
	"dynamic",
	"cinematic DRT"
], ie = [
	"none",
	"luminance",
	"max RGB",
	"average RGB",
	"sum RGB",
	"norm RGB",
	"basic power"
], M = [
	"neutral",
	"natural look",
	"portrait",
	"vibrant",
	"nature",
	"blue sky",
	"soft warm",
	"soft",
	"deep cool",
	"authentic cinema",
	"bright atmosphere"
], ae = [
	"sRGB (Rec.709)",
	"AdobeRGB",
	"Rec.2020"
], oe = [
	"none",
	"two exposures",
	"three exposures"
];
//#endregion
//#region src/glsl/common.ts
function se(e) {
	let t = e.toPrecision(10);
	return /[.e]/.test(t) ? t : `${t}.0`;
}
var ce = (e) => `vec3(${e.map(se).join(", ")})`, N = (e) => `mat3(${s(e).map(se).join(", ")})`, le = "vec3 bcEncode(vec3 x) {\n  vec3 a = abs(x);\n  vec3 e = mix(a * 12.92, 1.055 * pow(a, vec3(1.0 / 2.4)) - 0.055, greaterThanEqual(a, vec3(0.0031308)));\n  return sign(x) * e;\n}", ue = "vec3 bcSanitise(vec3 c) {\n  return vec3(\n    isnan(c.r) ? 0.0 : clamp(c.r, -1.0e6, 1.0e6),\n    isnan(c.g) ? 0.0 : clamp(c.g, -1.0e6, 1.0e6),\n    isnan(c.b) ? 0.0 : clamp(c.b, -1.0e6, 1.0e6));\n}", P = Math.fround, de = P(2350988701644575e-53), fe = 20;
function pe(e, t, n) {
	if (e <= 0 || e > fe) return null;
	for (let n = 0; n < e; n++) if (t[1 + n * 3] === 0) return null;
	let r = n.slice(0, e);
	for (let n = 1; n < e; n++) {
		let e = P(t[2 + (n - 1) * 3] / t[1 + (n - 1) * 3]);
		t[1 + n * 3] = P(t[1 + n * 3] - P(e * t[0 + n * 3])), r[n] = P(r[n] - P(e * r[n - 1]));
	}
	r[e - 1] = P(r[e - 1] / t[1 + (e - 1) * 3]);
	for (let n = e - 2; n >= 0; n--) r[n] = P(P(r[n] - P(t[0 + (n + 1) * 3] * r[n + 1])) / t[1 + n * 3]);
	return r;
}
var me = (e) => {
	for (let t = 0; t < e.length - 1; t++) if (e[t + 1] <= e[t]) return !1;
	return !0;
};
function he(e, t) {
	let n = e.length;
	if (n <= 1 || !me(e)) return null;
	let r = Array(3 * n).fill(0), i = Array(n).fill(0);
	r[1] = 1, r[3] = 0;
	for (let a = 1; a < n - 1; a++) i[a] = P(P(P(t[a + 1] - t[a]) / P(e[a + 1] - e[a])) - P(P(t[a] - t[a - 1]) / P(e[a] - e[a - 1]))), r[2 + (a - 1) * 3] = P(P(e[a] - e[a - 1]) / 6), r[1 + a * 3] = P(P(e[a + 1] - e[a - 1]) / 3), r[0 + (a + 1) * 3] = P(P(e[a + 1] - e[a]) / 6);
	return r[2 + (n - 2) * 3] = 0, r[1 + (n - 1) * 3] = 1, pe(n, r, i);
}
function ge(e, t) {
	let n = e.length;
	if (n <= 1 || !me(e)) return null;
	let r = Array(n).fill(0), i = Array(n + 1).fill(0);
	for (let i = 0; i < n - 1; i++) r[i] = P(P(t[i + 1] - t[i]) / P(e[i + 1] - e[i]));
	r[n - 1] = r[n - 2], i[0] = r[0], i[n - 1] = r[n - 1];
	for (let e = 1; e < n - 1; e++) i[e] = P(P(r[e - 1] + r[e]) * .5);
	for (let e = 0; e < n; e++) if (Math.abs(r[e]) < de) i[e] = 0, i[e + 1] = 0;
	else {
		let t = P(i[e] / r[e]), n = P(i[e + 1] / r[e]), a = P(P(t * t) + P(n * n));
		if (a > 9) {
			let o = P(Math.sqrt(a));
			i[e] = P(P(P(3 * t) * r[e]) / o), i[e + 1] = P(P(P(3 * n) * r[e]) / o);
		}
	}
	return i;
}
function _e(e, t) {
	let n = e.length;
	if (n <= 1 || !me(e)) return null;
	let r = Array(n).fill(0);
	r[0] = P(P(t[1] - t[0]) / P(e[1] - e[0]));
	for (let i = 1; i < n - 1; i++) r[i] = P(P(t[i + 1] - t[i - 1]) / P(e[i + 1] - e[i - 1]));
	return r[n - 1] = P(P(t[n - 1] - t[n - 2]) / P(e[n - 1] - e[n - 2])), r;
}
function ve(e, t, n) {
	return n === 0 ? he(e, t) : n === 1 ? _e(e, t) : ge(e, t);
}
function ye(e, t) {
	let n = e.length;
	for (let r = 0; r < n - 1; r++) if (t < e[r + 1]) return r;
	return n - 2;
}
function be(e, t, n, r) {
	let i = ye(e, t), a = P(t - e[i]), o = P(e[i + 1] - e[i]);
	return P(n[i] + a * (P(P(n[i + 1] - n[i]) / o) - (r[i + 1] / 6 + r[i] / 3) * o + a * (.5 * r[i] + a * (P(r[i + 1] - r[i]) / (6 * o)))));
}
function xe(e, t, n, r) {
	let i = ye(e, t), a = r[i], o = r[i + 1], s = P(e[i + 1] - e[i]), c = P(P(t - e[i]) / s), l = P(c * c), u = P(c * l), d = P(2 * u - 3 * l + 1), f = P(1 * u - 2 * l + c), p = P(-2 * u + 3 * l), m = P(1 * u - 1 * l);
	return P(P(P(P(d * n[i]) + P(P(f * s) * a)) + P(p * n[i + 1])) + P(P(m * s) * o));
}
function Se(e, t, n, r, i) {
	return i === 0 ? be(e, t, n, r) : xe(e, t, n, r);
}
//#endregion
//#region src/curve/lut.ts
var F = Math.fround, Ce = 65536, I = 65535, we = F(1 / I);
function L(e) {
	return Number.isFinite(e) && Math.abs(e) < 2147483648 ? Math.trunc(e) : -2147483648;
}
var Te = (e) => e > I ? I : e < 0 ? 0 : e;
function Ee(e, t) {
	if (t < e.firstPointX) return e.firstPointY;
	if (t > e.lastPointX) return e.lastPointY;
	let n = L(F(Se(e.x, F(t * we), e.y, e.coeffs, e.type) * I) + .5);
	return n > I ? I : n < 0 ? 0 : n;
}
var De = (e, t) => Ee(e, t) / Ce;
function Oe(e, t) {
	let n = e[3], r = t[3], i = 0, a = 0;
	for (let o = 0; o < 3; o++) {
		let s = F(t[o] / r), c = F(e[o] / n);
		if (s > 0 && c > 0) {
			let s = F(F(Math.log(F(t[o] / r))) / F(Math.log(F(e[o] / n))));
			i = F(i + s), a++;
		}
	}
	return i = a ? F(i * F(1 / a)) : 1, [
		F(1 / n),
		r,
		i
	];
}
function ke(e, t) {
	return F(e[1] * F(F(t * e[0]) ** +e[2]));
}
var Ae = [
	F(.7),
	F(.8),
	F(.9),
	1
];
function je(e, t) {
	let n = [], r = [];
	for (let [t, i] of e) {
		let e = F(t);
		(n.length === 0 || e > n[n.length - 1]) && (n.push(e), r.push(F(i)));
	}
	let i = n.length >= 2 ? ve(n, r, t) : null;
	if (!i) return je([[0, 0], [1, 1]], t);
	let a = n.length, o = {
		type: t,
		x: n,
		y: r,
		coeffs: i,
		firstPointX: L(F(n[0] * I)),
		lastPointX: L(F(n[a - 1] * I)),
		firstPointY: L(F(r[0] * I)),
		lastPointY: L(F(r[a - 1] * I))
	}, s = n[a - 1], c = Ae.map((e) => F(e * s)), l = c.map((e) => De(o, Te(L(F(e * Ce)))));
	return {
		...o,
		unbounded: Oe(c, l)
	};
}
function Me(e, t, n) {
	return t < 1 ? (Ee(e, Te(Te(L(F(t * Ce))) + (n?.index ?? 0))) + (n?.value ?? 0)) / Ce : ke(e.unbounded, t);
}
//#endregion
//#region src/curve/glsl.ts
var Ne = (e, t) => `${e}${Math.floor(t / 4)}.${"xyzw"[t % 4]}`, R = (e) => Ne("bcCurveX", e), Pe = (e) => Ne("bcCurveY", e), Fe = (e) => Ne("bcCurveC", e);
function Ie() {
	let e = [];
	for (let t = 1; t < 19; t++) e.push(`  if (t >= ${R(t)} && ${R(t + 1)} < 1.0e29) { xa = ${R(t)}; xb = ${R(t + 1)}; ya = ${Pe(t)}; yb = ${Pe(t + 1)}; ca = ${Fe(t)}; cb = ${Fe(t + 1)}; }`);
	return e.join("\n");
}
var Le = ce([
	v.matrixIn[3],
	v.matrixIn[4],
	v.matrixIn[5]
]), Re = `float bcCurveSample(float xi) {
  if (xi < bcCurveEnds.x) return bcCurveEnds.z;
  if (xi > bcCurveEnds.y) return bcCurveEnds.w;
  float t = xi * ${se(we)};
  float xa = ${R(0)};
  float xb = ${R(1)};
  float ya = ${Pe(0)};
  float yb = ${Pe(1)};
  float ca = ${Fe(0)};
  float cb = ${Fe(1)};
${Ie()}
  float h = xb - xa;
  float v;
  if (bcCurveExp.w < 0.5) {
    float dt = t - xa;
    v = ya + dt * ((yb - ya) / h - (cb / 6.0 + ca / 3.0) * h + dt * (0.5 * ca + dt * ((cb - ca) / (6.0 * h))));
  } else {
    float dx = (t - xa) / h;
    float dx2 = dx * dx;
    float dx3 = dx * dx2;
    v = (2.0 * dx3 - 3.0 * dx2 + 1.0) * ya + (dx3 - 2.0 * dx2 + dx) * h * ca + (-2.0 * dx3 + 3.0 * dx2) * yb + (dx3 - dx2) * h * cb;
  }
  float s = v * 65535.0 + 0.5;
  if (!(s < 2147483648.0)) s = 0.0;
  return clamp(floor(s), 0.0, 65535.0) / 65536.0;
}
float bcCurve(float v) {
  if (v < 1.0) return bcCurveSample(clamp(floor(v * 65536.0), 0.0, 65535.0));
  return bcCurveExp.y * pow(v * bcCurveExp.x, bcCurveExp.z);
}
float bcNorm(vec3 c, float norm) {
  if (norm > 0.5 && norm < 1.5) return dot(${Le}, c);
  if (norm > 1.5 && norm < 2.5) return max(c.r, max(c.g, c.b));
  if (norm > 3.5 && norm < 4.5) return c.r + c.g + c.b;
  if (norm > 4.5 && norm < 5.5) return sqrt(dot(c, c));
  if (norm > 5.5 && norm < 6.5) {
    vec3 sq = c * c;
    float den = sq.r + sq.g + sq.b;
    return den > 0.0 ? dot(c, sq) / den : 0.0;
  }
  return (c.r + c.g + c.b) / 3.0;
}
vec3 bcApplyCurve(vec3 c, float mul, float norm) {
  if (norm < 0.5) return max(vec3(bcCurve(c.r * mul), bcCurve(c.g * mul), bcCurve(c.b * mul)), vec3(0.0));
  float lum = mul * bcNorm(c, norm);
  float ratio = 1.0;
  if (lum > 0.0) ratio = mul * bcCurve(lum) / lum;
  return max(ratio * c, vec3(0.0));
}`, ze = "vec3 bcXyzToJzazbz(vec3 xyz) {\n  vec3 p = vec3(1.15 * xyz.x - 0.15 * xyz.z, 0.66 * xyz.y + 0.34 * xyz.x, xyz.z);\n  vec3 lms = mat3(0.41478972, -0.20151, -0.0166008, 0.579999, 1.120649, 0.2648, 0.014648, 0.0531008, 0.6684799) * p;\n  vec3 e = pow(max(lms / 10000.0, vec3(0.0)), vec3(0.159301758));\n  lms = pow((0.8359375 + 18.8515625 * e) / (1.0 + 18.6875 * e), vec3(134.034375));\n  vec3 iab = mat3(0.5, 3.524, 0.199076, 0.5, -4.066708, 1.096799, 0.0, 0.542708, -1.295875) * lms;\n  return vec3(max(0.44 * iab.x / (1.0 - 0.56 * iab.x) - 1.6295499532821566e-11, 0.0), iab.y, iab.z);\n}\nvec3 bcJzazbzToXyz(vec3 jab) {\n  float shifted = jab.x + 1.6295499532821566e-11;\n  float iz = max(shifted / (0.44 + 0.56 * shifted), 0.0);\n  vec3 lms = mat3(1.0, 1.0, 1.0, 0.1386050432715393, -0.1386050432715393, -0.096019242026319, 0.0580473161561189, -0.0580473161561189, -0.811891896056039) * vec3(iz, jab.y, jab.z);\n  vec3 e = pow(max(lms, vec3(0.0)), vec3(1.0 / 134.034375));\n  lms = 10000.0 * pow(max((0.8359375 - e) / (18.6875 * e - 18.8515625), vec3(0.0)), vec3(1.0 / 0.159301758));\n  vec3 p = mat3(1.9242264357876067, 0.3503167620949991, -0.0909828109828475, -1.0047923125953657, 0.7264811939316552, -0.3127282905230739, 0.037651404030618, -0.065384422948085, 1.5227665613052603) * lms;\n  float x = (p.x + 0.15 * p.z) / 1.15;\n  return vec3(x, (p.y - 0.34 * x) / 0.66, p.z);\n}", Be = "float bcCbrt(float v) {\n  return v > 0.0 ? pow(v, 1.0 / 3.0) : 0.0;\n}\nvec3 bcRgbToOklab(vec3 c) {\n  vec3 lms = mat3(0.4122214708, 0.2119034982, 0.0883024619, 0.5363325363, 0.6806995451, 0.2817188376, 0.0514459929, 0.1073969566, 0.6299787005) * c;\n  vec3 r = vec3(bcCbrt(lms.x), bcCbrt(lms.y), bcCbrt(lms.z));\n  return mat3(0.2104542553, 1.9779984951, 0.0259040371, 0.793617785, -2.428592205, 0.7827717662, -0.0040720403, 0.4505937099, -0.808675766) * r;\n}\nvec3 bcOklabToRgb(vec3 lab) {\n  vec3 r = mat3(1.0, 1.0, 1.0, 0.3963377774, -0.1055613458, -0.0894841775, 0.2158037573, -0.0638541728, -1.291485548) * lab;\n  return mat3(4.0767416621, -1.2684380046, -0.0041960863, -3.3077115913, 2.6097574011, -0.7034186147, 0.2309699292, -0.3413193965, 1.707614701) * (r * r * r);\n}\nfloat bcAcesNarkowicz(float x) {\n  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);\n}\nfloat bcAcesHill(float x) {\n  return clamp((x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081), 0.0, 1.0);\n}", Ve = [
	[
		1,
		0,
		0,
		0,
		1,
		0,
		0,
		0,
		1
	],
	[
		1.076,
		-.047,
		-.058,
		-.014,
		1.044,
		-.052,
		-.105,
		.049,
		1.076
	],
	[
		1.029,
		-.023,
		-.002,
		-.008,
		1.008,
		.007,
		-.074,
		.046,
		1.01
	],
	[
		1.074,
		-.054,
		-.071,
		.006,
		1.009,
		-.059,
		-.103,
		.06,
		1.086
	],
	[
		1.084,
		-.006,
		-.093,
		-.074,
		1.008,
		.06,
		-.011,
		.005,
		1.024
	],
	[
		1.218,
		-.119,
		-.099,
		.007,
		1.076,
		-.069,
		-.192,
		.048,
		1.154
	],
	[
		1.05,
		.02,
		-.01,
		-.02,
		1.02,
		0,
		-.01,
		-.02,
		1.03
	],
	[
		1.082,
		-.051,
		-.047,
		-.02,
		1.052,
		-.045,
		.103,
		.042,
		1.073
	],
	[
		.98,
		-.01,
		-.01,
		0,
		1.05,
		-.02,
		.02,
		.01,
		1.1
	],
	[
		1.02,
		-.01,
		-.01,
		-.03,
		1.04,
		-.01,
		0,
		-.03,
		1.03
	],
	[
		1.067,
		-.049,
		-.031,
		-.017,
		1.033,
		-.026,
		-.088,
		.042,
		1.055
	]
];
//#endregion
//#region src/derive.ts
function He(e) {
	let t = e.workflow_mode > 0;
	return {
		data: {
			exposure_fusion: e.exposure_fusion,
			exposure_stops: e.exposure_stops,
			exposure_bias: e.exposure_bias,
			preserve_colors: e.preserve_colors,
			workflow_mode: e.workflow_mode,
			use_rolloff: e.use_rolloff,
			shadow_lift: t ? 2 - e.shadow_lift : 1,
			highlight_gain: t ? e.highlight_gain : 1,
			contrast_brilliance_power: t ? e.contrast_brilliance_power : 1,
			purity_boost: t ? e.purity_boost : 0,
			gamut_threshold_c: t ? e.gamut_threshold_c : .15,
			gamut_threshold_m: t ? e.gamut_threshold_m : .15,
			gamut_threshold_y: t ? e.gamut_threshold_y : .15,
			gamut_limit_c: t ? e.gamut_limit_c : .2,
			gamut_limit_m: t ? e.gamut_limit_m : .3,
			gamut_limit_y: t ? e.gamut_limit_y : .2,
			ucs_saturation_balance: t ? e.ucs_saturation_balance : 0,
			saturation_boost: t ? e.saturation_boost : 0,
			gamut_strength: t ? e.gamut_strength : 0,
			highlight_corr: t ? e.highlight_corr : 0,
			color_space: e.color_space,
			color_look: e.color_look,
			look_opacity: e.look_opacity
		},
		curve: je(A(e), e.curve_type)
	};
}
function Ue(e) {
	return e === 0 ? [
		.2126,
		.7152,
		.0722
	] : e === 1 ? [
		.2974,
		.6273,
		.0753
	] : [
		.2627,
		.678,
		.0593
	];
}
function We(e) {
	return e.color_look > 0 || e.workflow_mode > 0 || e.shadow_lift !== 1 || e.highlight_gain !== 1 || e.ucs_saturation_balance !== 0 || e.gamut_strength > 0 || e.purity_boost !== 0 || e.highlight_corr !== 0;
}
var Ge = 5, Ke = (e) => Array.from({ length: Ge }, (t, n) => `${e}${n}`), qe = [
	...Ke("bcCurveX"),
	...Ke("bcCurveY"),
	...Ke("bcCurveC"),
	"bcCurveEnds",
	"bcCurveExp"
], Je = {
	...Object.fromEntries(qe.map((e) => [e, "vec4"])),
	bcFlags: "vec4",
	bcTone: "vec4",
	bcSat: "vec4",
	bcGamutTh: "vec4",
	bcGamutS: "vec4",
	bcLuma: "vec4",
	bcLook: "mat3",
	bcFusion: "vec4"
}, Ye = 1e30, Xe = 1e30, Ze = (e, t) => Array.from({ length: 20 }, (n, r) => e[r] ?? t), z = (e, t) => e.slice(t * 4, t * 4 + 4);
function Qe(t) {
	let { data: n, curve: r } = t, i = Ze(r.x, Ye), a = Ze(r.y, 0), o = Ze(r.coeffs.slice(0, r.x.length), 0), c = Math.min(Xe, Math.max(-1e30, r.unbounded[2])), l = (e, t) => (1 - (1 - e)) / Math.sqrt(Math.max(1.001, 1 + t) - 1), u = n.color_look > 0 ? Ve[n.color_look] : e, d = n.look_opacity, f = u.map((e, t) => (t % 4 == 0 ? 1 - d : 0) + d * e);
	return {
		bcCurveX0: z(i, 0),
		bcCurveX1: z(i, 1),
		bcCurveX2: z(i, 2),
		bcCurveX3: z(i, 3),
		bcCurveX4: z(i, 4),
		bcCurveY0: z(a, 0),
		bcCurveY1: z(a, 1),
		bcCurveY2: z(a, 2),
		bcCurveY3: z(a, 3),
		bcCurveY4: z(a, 4),
		bcCurveC0: z(o, 0),
		bcCurveC1: z(o, 1),
		bcCurveC2: z(o, 2),
		bcCurveC3: z(o, 3),
		bcCurveC4: z(o, 4),
		bcCurveEnds: [
			r.firstPointX,
			r.lastPointX,
			r.firstPointY / 65536,
			r.lastPointY / 65536
		],
		bcCurveExp: [
			r.unbounded[0],
			r.unbounded[1],
			c,
			r.type
		],
		bcFlags: [
			n.workflow_mode,
			n.preserve_colors,
			+!!We(n),
			n.exposure_fusion
		],
		bcTone: [
			n.shadow_lift,
			n.highlight_gain,
			n.contrast_brilliance_power,
			n.use_rolloff
		],
		bcSat: [
			n.ucs_saturation_balance,
			n.saturation_boost,
			n.gamut_strength,
			n.highlight_corr
		],
		bcGamutTh: [
			1 - n.gamut_threshold_c,
			1 - n.gamut_threshold_m,
			1 - n.gamut_threshold_y,
			n.purity_boost
		],
		bcGamutS: [
			l(n.gamut_threshold_c, n.gamut_limit_c),
			l(n.gamut_threshold_m, n.gamut_limit_m),
			l(n.gamut_threshold_y, n.gamut_limit_y),
			+(n.color_look > 0)
		],
		bcLuma: [...Ue(n.color_space), 0],
		bcLook: s(n.color_look > 0 ? f : e),
		bcFusion: n.exposure_fusion > 0 ? [
			n.exposure_fusion,
			n.preserve_colors,
			n.exposure_stops,
			n.exposure_bias
		] : [
			0,
			0,
			0,
			0
		]
	};
}
var $e = (e) => Qe(He(e)), et = N(v.matrixIn), tt = N(v.matrixOut), nt = se(2 ** .25), rt = `${ze}
${Be}
float bcPow(float x, float y) {
  return x > 0.0 ? pow(x, y) : (y > 0.0 ? 0.0 : 1.0);
}
vec3 bcCinematic(vec3 c, out float yOut) {
  vec3 lab = bcRgbToOklab(c);
  float lOk = lab.x;
  float maskOk = 1.0 / (1.0 + exp((lOk - 0.5) * 10.0));
  float weightOk = 2.0 * maskOk - 1.0;
  float midWeight = 1.0 - weightOk * weightOk * (0.7 + 0.3 * lOk);
  float chroma = length(lab.yz);
  float vibrance = max(0.0, 1.0 - chroma * 2.5);
  lab.yz *= (1.0 + bcSat.y * midWeight * vibrance) * (1.0 + bcSat.x * (weightOk * weightOk * weightOk));
  float chromaSat = length(lab.yz);
  float maxChroma = max(0.01, 0.32 * (1.0 - max(0.0, lOk - 0.2)));
  float knee = min(0.3, maxChroma * 0.75);
  if (chromaSat > knee && chromaSat > 1.0e-6) {
    float excess = chromaSat - knee;
    lab.yz *= (knee + excess / (1.0 + 2.0 * excess)) / chromaSat;
  }
  float lAchromatic = lab.x;
  chroma = length(lab.yz);
  float vNorm = sqrt(lAchromatic * lAchromatic + chroma * chroma);
  float purity = vNorm > 1.0e-6 ? chroma / vNorm : 0.0;
  float purityComp = purity > 0.5 ? 0.5 + (purity - 0.5) / (1.0 + 0.2 * (purity - 0.5)) : purity;
  float vPos = max(0.0, vNorm);
  float vOrig = (bcTone.z != 1.0 && bcTone.z > 0.0) ? bcPow(vPos, bcTone.z) : vPos;
  vOrig *= (bcTone.y + 1.189) * (1.0 - 0.5 * purity);
  if (bcTone.x != 0.0) vOrig = bcPow(vOrig, bcTone.x);
  float vNew = bcAcesHill(vOrig);
  float compression = vNorm > 1.0e-4 ? vNew / vNorm : 1.0;
  float saturationGate = clamp(bcPow(compression, 0.5 * (1.0 - bcSat.w)), 0.0, 1.0);
  lab.x = vNew * sqrt(max(0.0, 1.0 - purityComp * purityComp));
  lab.yz *= (vNew * purityComp * saturationGate) / max(chroma, 1.0e-6);
  lab.x = lab.x * 0.75 + lAchromatic * 0.25;
  vec3 o = bcOklabToRgb(lab);
  if (vNew > 0.85) {
    float hlT = clamp((vNew - 0.85) / 0.15, 0.0, 1.0);
    float hlDesat = hlT * hlT * (3.0 - 2.0 * hlT);
    o = o * (1.0 - hlDesat) + hlDesat;
  }
  yOut = lab.x;
  return o;
}
vec3 bcJzStage(vec3 c, bool cinematic, vec3 luma) {
  vec3 xyz = max(${et} * c, vec3(0.0));
  vec3 jab = bcXyzToJzazbz(xyz * 400.0);
  bool modified = false;
  if ((bcSat.x != 0.0 || bcSat.y != 0.0) && !cinematic) {
    float chroma = max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b);
    float effective = bcSat.x * min(chroma * 2.0, 1.0);
    if (bcSat.x != 0.0) {
      float lUcs = sqrt(xyz.y);
      float n = (lUcs - 0.65) / 0.65;
      float maskShadow = 1.0 / (1.0 + exp(n * 4.0));
      float adjust = effective * (2.0 * maskShadow - 1.0) * min(lUcs * 4.0, 1.0);
      jab.yz *= 1.0 + adjust;
    }
    if (bcSat.y != 0.0) jab.yz *= 1.0 + bcSat.y;
    modified = true;
  }
  if (bcSat.z > 0.0) {
    jab.yz *= 1.0 - bcSat.z * (0.2 + 0.2 * sqrt(xyz.y));
    modified = true;
  }
  if (bcSat.w != 0.0) {
    float hlMask = clamp((jab.x - 0.22) / 0.68, 0.0, 1.0);
    if (hlMask > 0.0) {
      jab.yz *= 1.0 - abs(bcSat.w) * hlMask * 0.75;
      float angle = bcSat.w * hlMask * 1.5;
      float ca = cos(angle);
      float sa = sin(angle);
      jab.yz = vec2(jab.y * ca - jab.z * sa, jab.y * sa + jab.z * ca);
      modified = true;
    }
  }
  if (jab.x > 0.95) {
    jab.yz *= clamp((1.0 - jab.x) * 20.0, 0.0, 1.0);
    modified = true;
  }
  if (!modified) return c;
  vec3 o = ${tt} * (bcJzazbzToXyz(jab) / 400.0);
  float lowest = min(o.r, min(o.g, o.b));
  if (lowest < 0.0) {
    float l = dot(luma, o);
    if (l > 0.0) o = l + (l / (l - lowest)) * (o - l);
  }
  return o;
}
vec3 bcGamutCompress(vec3 c) {
  float ac = max(c.r, max(c.g, c.b));
  if (!(ac > 0.0)) return c;
  vec3 dist = (ac - c) / ac;
  vec3 th = bcGamutTh.xyz;
  vec3 s = bcGamutS.xyz;
  vec3 compressed = s * sqrt(max(dist - th + s * s * 0.25, vec3(0.0))) - s * sqrt(s * s * 0.25) + th;
  vec3 cd = mix(compressed, dist, lessThan(dist, th));
  return c * (1.0 - bcSat.z) + (ac - cd * ac) * bcSat.z;
}
bool bcOutside(vec3 c) {
  return any(lessThan(c, vec3(0.0))) || any(greaterThan(c, vec3(1.0)));
}
vec3 bcPostprocess(vec3 rgb) {
  float mode = bcFlags.x;
  bool cinematic = mode > 2.5;
  vec3 luma = bcLuma.xyz;
  vec3 c = clamp(rgb, -1.0e6, 1.0e6);
  if (bcGamutS.w > 0.5) c = max(bcLook * c, vec3(0.0));
  if (bcTone.y != 1.0 && !cinematic) c *= bcTone.y;
  if (bcTone.x != 1.0 && !cinematic) {
    c = vec3(c.r > 0.0 ? pow(c.r, bcTone.x) : c.r, c.g > 0.0 ? pow(c.g, bcTone.x) : c.g, c.b > 0.0 ? pow(c.b, bcTone.x) : c.b);
  }
  vec3 xyz = ${et} * c;
  float yIn = xyz.y;
  float yOut = yIn;
  if (mode > 0.5 && mode < 2.5) {
    vec3 jab = bcXyzToJzazbz(max(xyz, vec3(0.0)) * 400.0);
    float lj = clamp(jab.x, 0.0, 1.0);
    float kScale = 1.0 + 0.6 * lj * lj;
    float xScaled = yIn / kScale;
    yOut = (mode < 1.5 ? bcAcesNarkowicz(xScaled * ${nt}) : bcAcesHill(xScaled * 2.0 * ${nt})) * kScale;
  } else if (cinematic) {
    c = bcCinematic(c, yOut);
  }
  if (!cinematic) c *= yOut / max(yIn, 1.0e-6);
  if (bcTone.w > 0.0 && yOut > 0.8) {
    float factor = clamp((yOut - 0.8) / 0.2, 0.0, 1.0) * bcTone.w;
    c = c * (1.0 - factor) + (cinematic ? 1.0 : yOut) * factor;
  }
  if (bcSat.x != 0.0 || bcSat.z > 0.0 || bcSat.w != 0.0) c = bcJzStage(c, cinematic, luma);
  if (bcSat.z > 0.0) c = bcGamutCompress(c);
  if (bcGamutTh.w != 0.0) {
    float lumaP = dot(luma, c);
    c += bcGamutTh.w * bcSat.z * (c - lumaP);
    if (bcOutside(c)) {
      vec3 reach = mix(mix(vec3(1.0), (1.0 - lumaP) / max(c - lumaP, vec3(1.0e-6)), greaterThan(c, vec3(1.0))),
        lumaP / max(lumaP - c, vec3(1.0e-6)), lessThan(c, vec3(0.0)));
      c = lumaP + max(0.0, min(reach.r, min(reach.g, reach.b))) * (c - lumaP);
    }
  }
  if (mode > 0.5 && bcSat.y != 0.0) {
    float l = dot(luma, c);
    float protR = max(0.0, 1.0 - abs(c.r - l) * 1.5);
    float protB = max(0.0, 1.0 - abs(c.b - l) * 1.5);
    c.r += bcSat.y * (c.r - l) * protR;
    c.b += bcSat.y * (c.b - l) * protB;
  }
  if (bcOutside(c)) {
    float target = clamp(dot(luma, c), 0.0, 1.0);
    float t = 1.0;
    if (c.r < 0.0) t = min(t, target / (target - c.r));
    if (c.g < 0.0) t = min(t, target / (target - c.g));
    if (c.b < 0.0) t = min(t, target / (target - c.b));
    if (c.r > 1.0) t = min(t, (1.0 - target) / (c.r - target));
    if (c.g > 1.0) t = min(t, (1.0 - target) / (c.g - target));
    if (c.b > 1.0) t = min(t, (1.0 - target) / (c.b - target));
    c = target + max(0.0, t) * (c - target);
  }
  return c;
}`, it = "base-curve.transform", at = $e(k), ot = `${ue}
${le}
${Re}
${rt}`;
function st(e) {
	let t = "c = bcApplyCurve(work, 1.0, bcFlags.y);", n = e ? `if (bcFlags.w > 0.5 && slTransformPassValid) {
    c = ${e};
  } else {
    ${t}
  }` : t;
	return `vec3 pipelineToDisplay(vec3 lin) {
  vec3 work = ${N(g)} * bcSanitise(lin);
  vec3 c;
  ${n}
  if (bcFlags.z > 0.5 || bcFlags.w > 0.5) c = bcPostprocess(c);
  return bcEncode(${N(_)} * c);
}`;
}
function ct(e) {
	return {
		id: it,
		name: "Base Curve",
		description: "Base Curve: a curve you draw, then one of four tone-mapping methods (display, kinematic, dynamic, cinematic DRT), colour looks and gamut compression, after Christian Bouhon's base curve.",
		glsl: st(e?.fused),
		helpers: e?.helpers ? `${ot}\n${e.helpers}` : ot,
		skipBaseCurve: !0,
		skipToneShoulder: !0,
		params: y(O),
		derive: {
			uniforms: C(Je, at),
			fn: (e) => $e(x(O, e))
		},
		...e ? { prepass: e.prepass } : {}
	};
}
var lt = () => qe.map((e) => ({
	key: e,
	glslType: Je[e],
	default: at[e]
})), ut = null;
function dt(e) {
	ut = e;
}
function B() {
	if (!ut) throw Error("[base-curve] api() called before activate()");
	return ut;
}
function V(e, t, ...n) {
	return B().react.createElement(e, t, ...n);
}
//#endregion
//#region src/panel/capture.ts
function ft(e) {
	return JSON.stringify(e, (e, t) => typeof t == "object" && t && !Array.isArray(t) ? Object.fromEntries(Object.entries(t).sort(([e], [t]) => e < t ? -1 : +(e > t))) : t);
}
function pt(e, t) {
	let n = {
		...e.previewParams ?? e.params,
		displayTransform: null
	}, r = {};
	for (let [t, n] of Object.entries(e.previewParamBag ?? e.paramBag)) t.startsWith("base-curve.transform") || (r[t] = n);
	return ft([
		e.photoId,
		n,
		r,
		t
	]);
}
function mt() {
	let e = null, t = null, n = null;
	return {
		peek: (t) => e?.key === t ? e.value : null,
		ensure(r, i, a, o, s = !1) {
			if (e?.key === r) return Promise.resolve(e.value);
			if (t?.key === r) return t.promise;
			if (n === r && !s) return Promise.resolve(null);
			n = null;
			let c = o().then((t) => {
				if (!t) return n = r, null;
				let o = {
					frame: t,
					rect: i,
					nonce: a
				};
				return e = {
					key: r,
					value: o
				}, o;
			}).catch((e) => {
				throw n = r, e;
			}).finally(() => {
				t?.promise === c && (t = null);
			});
			return t = {
				key: r,
				promise: c
			}, c;
		},
		clear() {
			e = null, t = null, n = null;
		}
	};
}
function ht(e, t, n = !1) {
	if (t.w <= 0 || t.h <= 0) return null;
	let r = (e.x - t.x) / t.w, i = (e.y - t.y) / t.h;
	return n ? {
		u: Math.min(1, Math.max(0, r)),
		v: Math.min(1, Math.max(0, i))
	} : r < 0 || r > 1 || i < 0 || i > 1 ? null : {
		u: r,
		v: i
	};
}
function gt(e, t, n, r, i) {
	let { width: a, height: o, data: s } = e, c = Math.min(a - 1, Math.max(0, Math.floor(Math.min(t, r) * a))), l = Math.min(o - 1, Math.max(0, Math.floor(Math.min(n, i) * o))), u = Math.min(a - 1, Math.max(c, Math.ceil(Math.max(t, r) * a) - 1)), d = Math.min(o - 1, Math.max(l, Math.ceil(Math.max(n, i) * o) - 1)), f = 0, p = 0, m = 0;
	for (let e = l; e <= d; e++) for (let t = c; t <= u; t++) {
		let n = (e * a + t) * 4;
		f += s[n], p += s[n + 1], m += s[n + 2];
	}
	let h = (u - c + 1) * (d - l + 1);
	return [
		f / h,
		p / h,
		m / h
	];
}
var _t = ([e, t, n]) => .2126 * e + .7152 * t + .0722 * n, vt = (e) => Math.min(1, Math.max(0, _t(e))), yt = .001, bt = .04, xt = .001, H = (e, t) => t > 0 ? Math.log(e * t + 1) / Math.log(t + 1) : e, St = (e, t) => t > 0 ? ((t + 1) ** +e - 1) / t : e, U = (e) => e < 0 ? 0 : e > 1 ? 1 : e;
function Ct(e, t) {
	return {
		x: 8,
		y: 8,
		w: Math.max(1, e - 16),
		h: Math.max(1, t - 16)
	};
}
var wt = (e, t, n) => ({
	mx: (e - n.x) / n.w,
	my: 1 - (t - n.y) / n.h
}), Tt = (e, t, n) => ({
	x: n.x + e * n.w,
	y: n.y + (1 - t) * n.h
}), Et = (e, t) => ({
	gx: H(e[0], t),
	gy: H(e[1], t)
});
function Dt(e, t, n, r) {
	let i = U(t), a = U(n), o = bt * bt, s = -1;
	return e.forEach((e, t) => {
		let { gx: n, gy: c } = Et(e, r), l = (a - c) * (a - c) + (i - n) * (i - n);
		l < o && (o = l, s = t);
	}), s;
}
function Ot(e, t) {
	let n = e.findIndex((e) => e[0] > t);
	return n < 0 ? e.length : n;
}
function kt(e, t, n) {
	if (e.length >= 20) return null;
	let r = Ot(e, t), i = r > 0 ? e[r - 1][0] + yt : 0, a = r < e.length ? e[r][0] - yt : 1;
	if (i > a) return null;
	let o = [Math.min(a, Math.max(i, t)), U(n)];
	return {
		nodes: [
			...e.slice(0, r),
			o,
			...e.slice(r)
		],
		selected: r
	};
}
var At = (e, t, n) => e.map((e, r) => r === t ? n : e), jt = (e, t) => e.filter((e, n) => n !== t);
function Mt(e, t, n, r) {
	let i = U(e[t][0] + n), a = U(e[t][1] + r), o = e.length - 1;
	return t > 0 && t < o && (i <= e[t - 1][0] || i >= e[t + 1][0]) ? {
		nodes: jt(e, t),
		selected: -2
	} : {
		nodes: At(e, t, [Ft(e, t, i), a]),
		selected: t
	};
}
function Nt(e, t, n, r) {
	return {
		nodes: At(e, t, [Ft(e, t, e[t][0] + n), U(e[t][1] + r)]),
		selected: t
	};
}
function Pt(e, t, n, r) {
	return {
		nodes: At(e, t, n === "x" ? [Ft(e, t, r), e[t][1]] : [e[t][0], U(r)]),
		selected: t
	};
}
function Ft(e, t, n) {
	let r = t > 0 ? e[t - 1][0] + yt : 0, i = t < e.length - 1 ? e[t + 1][0] - yt : 1;
	return Math.min(Math.max(n, r), Math.max(i, r));
}
function It(e, t, n, r) {
	return {
		dx: St(H(e[0], r) + (n.mx - t.mx), r) - e[0],
		dy: St(H(e[1], r) + (n.my - t.my), r) - e[1]
	};
}
function Lt(e, t, n) {
	let r = Ot(e, t);
	return r > 0 && t - e[r - 1][0] <= .025 || r < e.length && e[r][0] - t <= .025 ? null : kt(e, t, n);
}
function Rt(e, t) {
	return t === 0 ? {
		nodes: At(e, 0, [0, 0]),
		selected: t
	} : t === e.length - 1 ? {
		nodes: At(e, t, [1, 1]),
		selected: t
	} : {
		nodes: jt(e, t),
		selected: -2
	};
}
var zt = (e) => Math.floor(e / 2), Bt = (e) => (e.shiftKey ? 10 : 1) * (e.ctrlKey ? .1 : 1);
function Vt(e) {
	let t = (e) => (e * 100).toFixed(2), n = (e[1] - e[0]) * 100;
	return `${t(e[0])} / ${t(e[1])} ( ${n >= 0 ? "+" : "-"}${Math.abs(n).toFixed(2)})`;
}
function Ht(e, t, n = 255) {
	let r = je(e, t);
	return Array.from({ length: n + 1 }, (e, t) => {
		let i = t / n;
		return [i, U(Me(r, i))];
	});
}
var Ut = (e, t, n) => U(Me(je(e, t), n)), Wt = 1 / 250, Gt = .001, Kt = (e, t, n) => e < t ? t : e > n ? n : e;
function qt(e, t, n) {
	let r = 1, i = -1;
	return e.forEach((e, a) => {
		if (e[0] < Gt || e[0] > .999) return;
		let o = Math.abs(H(e[0], n) - H(t, n));
		o < r && (r = o, i = a);
	}), {
		index: i,
		distance: r
	};
}
function Jt(e, t, n, r, i) {
	let a = qt(e, n, i), o = e, s = a.index;
	if (s < 0 || a.distance > .0625) {
		let r = Kt(n, Gt, .999), i = kt(e, r, Ut(e, t, r));
		if (!i) return null;
		o = i.nodes, s = i.selected;
	}
	return {
		nodes: o.map((e, t) => t === s ? [e[0], Kt(e[1] + r, 0, 1)] : e),
		selected: s
	};
}
var Yt = (e, t, n) => (Ut(e, t, n) - n) * 100, Xt = (e) => `${e < 0 ? "-" : "+"}${Math.abs(e).toFixed(1)}%`;
//#endregion
//#region src/panel/nodes.ts
function W(e) {
	let t = { node_count: Math.min(e.length, 20) };
	for (let n = 0; n < 20; n++) t[E(n, "x")] = e[n]?.[0] ?? 0, t[E(n, "y")] = e[n]?.[1] ?? 0;
	return t;
}
var G = (e) => A(e), Zt = [
	[0, 0],
	[.5, .5],
	[1, 1]
];
function Qt(e, t = .001) {
	let n = e.map(([e]) => e);
	for (let e = 1; e < n.length; e++) n[e] = Math.max(n[e], n[e - 1] + t);
	n[n.length - 1] = Math.max(e[e.length - 1][0], n[n.length - 1]);
	let r = n.length - 1;
	n[r] = Math.min(1, e[r][0]);
	for (let e = r - 1; e >= 0; e--) n[e] = Math.min(n[e], n[e + 1] - t);
	return e.map(([, e], t) => [n[t], e]);
}
//#endregion
//#region src/panel/presets.ts
var $t = [
	{
		name: "Nikon D750",
		maker: "NIKON CORPORATION",
		model: "NIKON D750",
		filter: !0,
		nodes: [
			[0, 0],
			[.018124, .026126],
			[.143357, .370145],
			[.330116, .730507],
			[.457952, .853462],
			[.73495, .965061],
			[.904758, .985699],
			[1, 1]
		]
	},
	{
		name: "Nikon D5100",
		maker: "NIKON CORPORATION",
		model: "NIKON D5100",
		filter: !0,
		nodes: [
			[0, 0],
			[.001113, 506e-6],
			[.002842, .001338],
			[.005461, .00247],
			[.011381, .006099],
			[.013303, .007758],
			[.034638, .041119],
			[.044441, .063882],
			[.070338, .139639],
			[.096068, .210915],
			[.137693, .310295],
			[.206041, .432674],
			[.255508, .504447],
			[.30277, .569576],
			[.425625, .726755],
			[.554526, .839541],
			[.621216, .882839],
			[.702662, .927072],
			[.897426, .990984],
			[1, 1]
		]
	},
	{
		name: "Nikon D7000",
		maker: "NIKON CORPORATION",
		model: "NIKON D7000",
		filter: !0,
		nodes: [
			[0, 0],
			[.001943, .00304],
			[.019814, .02881],
			[.080784, .210476],
			[.1457, .383873],
			[.295961, .654041],
			[.651915, .952819],
			[1, 1]
		]
	},
	{
		name: "Nikon D7200",
		maker: "NIKON CORPORATION",
		model: "NIKON D7200",
		filter: !0,
		nodes: [
			[0, 0],
			[.001604, .001334],
			[.007401, .005237],
			[.009474, .00689],
			[.017348, .017176],
			[.032782, .044336],
			[.048033, .086548],
			[.075803, .168331],
			[.109539, .273539],
			[.137373, .364645],
			[.231651, .597511],
			[.323797, .736475],
			[.383796, .805797],
			[.462284, .872247],
			[.549844, .918328],
			[.678855, .962361],
			[.817445, .990406],
			[1, 1]
		]
	},
	{
		name: "NIKON D7500",
		maker: "NIKON CORPORATION",
		model: "NIKON D7500",
		filter: !0,
		nodes: [
			[0, 0],
			[892e-6, .001062],
			[.00228, .001768],
			[.013983, .011368],
			[.032597, .0447],
			[.050065, .097131],
			[.084129, .219954],
			[.120975, .336806],
			[.17073, .473752],
			[.258677, .647113],
			[.409997, .827417],
			[.499979, .889468],
			[.615564, .94196],
			[.665272, .957736],
			[.832126, .991968],
			[1, 1]
		]
	},
	{
		name: "Sony DSC-RX100M2",
		maker: "SONY",
		model: "DSC-RX100M2",
		filter: !0,
		nodes: [
			[0, 0],
			[.015106, .008116],
			[.070077, .093725],
			[.107484, .170723],
			[.191528, .341093],
			[.257996, .458453],
			[.305381, .537267],
			[.326367, .569257],
			[.448067, .723742],
			[.509627, .777966],
			[.676751, .898797],
			[1, 1]
		]
	},
	{
		name: "Canon EOS 6D",
		maker: "Canon",
		model: "Canon EOS 6D",
		filter: !0,
		nodes: [
			[0, .002917],
			[751e-6, .001716],
			[.006011, .004438],
			[.020286, .021725],
			[.048084, .085918],
			[.093914, .233804],
			[.162284, .431375],
			[.257701, .629218],
			[.384673, .800332],
			[.547709, .917761],
			[.751315, .988132],
			[1, .999943]
		]
	},
	{
		name: "Fujifilm X100S",
		maker: "Fujifilm",
		model: "X100S",
		filter: !0,
		nodes: [
			[0, 0],
			[.009145, .007905],
			[.02657, .032201],
			[.131526, .289717],
			[.175858, .395263],
			[.350981, .696899],
			[.614997, .959451],
			[1, 1]
		]
	},
	{
		name: "Fujifilm X100T",
		maker: "Fujifilm",
		model: "X100T",
		filter: !0,
		nodes: [
			[0, 0],
			[.009145, .007905],
			[.02657, .032201],
			[.131526, .289717],
			[.175858, .395263],
			[.350981, .696899],
			[.614997, .959451],
			[1, 1]
		]
	},
	{
		name: "Canon EOS 5D Mark II",
		maker: "Canon",
		model: "Canon EOS 5D Mark II",
		filter: !0,
		nodes: [
			[0, 366e-6],
			[.00656, .003504],
			[.02731, .029834],
			[.045915, .07023],
			[.206554, .539895],
			[.442337, .872409],
			[.673263, .971703],
			[1, .999832]
		]
	},
	{
		name: "Pentax K-5",
		maker: "Pentax",
		model: "Pentax K-5",
		filter: !0,
		nodes: [
			[0, 0],
			[.004754, .002208],
			[.009529, .004214],
			[.023713, .013508],
			[.031866, .020352],
			[.046734, .034063],
			[.059989, .052413],
			[.088415, .09603],
			[.13661, .190629],
			[.17448, .256484],
			[.205192, .30743],
			[.228896, .348447],
			[.286411, .42868],
			[.355314, .513527],
			[.440014, .607651],
			[.567096, .732791],
			[.620597, .775968],
			[.760355, .881828],
			[.875139, .960682],
			[1, 1]
		]
	},
	{
		name: "Nikon D90",
		maker: "NIKON CORPORATION",
		model: "NIKON D90",
		filter: !0,
		nodes: [
			[0, 0],
			[.011702, .012659],
			[.122918, .289973],
			[.153642, .342731],
			[.246855, .510114],
			[.448958, .73382],
			[.666759, .89429],
			[1, 1]
		]
	},
	{
		name: "Nikon D800",
		maker: "NIKON",
		model: "NIKON D800",
		filter: !0,
		nodes: [
			[0, 0],
			[.001773, .001936],
			[.009671, .009693],
			[.016754, .020617],
			[.024884, .037309],
			[.048174, .107768],
			[.056932, .139532],
			[.085504, .233303],
			[.130378, .349747],
			[.155476, .405445],
			[.175245, .445918],
			[.217657, .516873],
			[.308475, .668608],
			[.375381, .754058],
			[.459858, .839909],
			[.509567, .881543],
			[.654394, .960877],
			[.78338, .999161],
			[.85931, 1],
			[1, 1]
		]
	},
	{
		name: "Olympus OM-D E-M10 II",
		maker: "OLYMPUS CORPORATION    ",
		model: "E-M10MarkII     ",
		filter: !0,
		nodes: [
			[0, 0],
			[.005707, .004764],
			[.018944, .024456],
			[.054501, .129992],
			[.075665, .211873],
			[.119641, .365771],
			[.173148, .532024],
			[.247979, .668989],
			[.357597, .780138],
			[.459003, .839829],
			[.626844, .904426],
			[.769425, .948541],
			[.820429, .964715],
			[1, 1]
		]
	}
], en = [
	{
		name: "cubic spline",
		maker: "",
		model: "",
		filter: !1,
		nodes: [[0, 0], [1, 1]]
	},
	{
		name: "neutral",
		maker: "",
		model: "",
		filter: !0,
		nodes: [
			[0, 0],
			[.005, .0025],
			[.15, .3],
			[.4, .7],
			[.75, .95],
			[1, 1]
		]
	},
	{
		name: "canon eos like",
		maker: "Canon",
		model: "",
		filter: !1,
		nodes: [
			[0, 0],
			[.028226, .029677],
			[.120968, .232258],
			[.459677, .747581],
			[.858871, .967742],
			[1, 1]
		]
	},
	{
		name: "canon eos like alternate",
		maker: "Canon",
		model: "EOS 5D Mark%",
		filter: !1,
		nodes: [
			[0, 0],
			[.02621, .029677],
			[.108871, .232258],
			[.350806, .747581],
			[.669355, .967742],
			[1, 1]
		]
	},
	{
		name: "nikon like",
		maker: "NIKON",
		model: "",
		filter: !1,
		nodes: [
			[0, 0],
			[.03629, .036532],
			[.120968, .228226],
			[.459677, .759678],
			[.858871, .983468],
			[1, 1]
		]
	},
	{
		name: "nikon like alternate",
		maker: "NIKON",
		model: "%D____%",
		filter: !1,
		nodes: [
			[0, 0],
			[.012097, .007322],
			[.072581, .130742],
			[.310484, .729291],
			[.611321, .951613],
			[1, 1]
		]
	},
	{
		name: "sony alpha like",
		maker: "SONY",
		model: "",
		filter: !1,
		nodes: [
			[0, 0],
			[.031949, .036532],
			[.105431, .228226],
			[.434505, .759678],
			[.855738, .983468],
			[1, 1]
		]
	},
	{
		name: "pentax like",
		maker: "PENTAX",
		model: "",
		filter: !1,
		nodes: [
			[0, 0],
			[.032258, .024596],
			[.120968, .166419],
			[.205645, .328527],
			[.604839, .790171],
			[1, 1]
		]
	},
	{
		name: "ricoh like",
		maker: "RICOH",
		model: "",
		filter: !1,
		nodes: [
			[0, 0],
			[.032259, .024596],
			[.120968, .166419],
			[.205645, .328527],
			[.604839, .790171],
			[1, 1]
		]
	},
	{
		name: "olympus like",
		maker: "OLYMPUS",
		model: "",
		filter: !1,
		nodes: [
			[0, 0],
			[.033962, .028226],
			[.249057, .439516],
			[.501887, .798387],
			[.750943, .955645],
			[1, 1]
		]
	},
	{
		name: "olympus like alternate",
		maker: "OLYMPUS",
		model: "E-M%",
		filter: !1,
		nodes: [
			[0, 0],
			[.012097, .010322],
			[.072581, .167742],
			[.310484, .711291],
			[.645161, .956855],
			[1, 1]
		]
	},
	{
		name: "panasonic like",
		maker: "Panasonic",
		model: "",
		filter: !1,
		nodes: [
			[0, 0],
			[.03629, .024596],
			[.120968, .166419],
			[.205645, .328527],
			[.604839, .790171],
			[1, 1]
		]
	},
	{
		name: "leica like",
		maker: "Leica",
		model: "",
		filter: !1,
		nodes: [
			[0, 0],
			[.036291, .024596],
			[.120968, .166419],
			[.205645, .328527],
			[.604839, .790171],
			[1, 1]
		]
	},
	{
		name: "kodak easyshare like",
		maker: "EASTMAN KODAK COMPANY",
		model: "",
		filter: !1,
		nodes: [
			[0, 0],
			[.044355, .020967],
			[.133065, .154322],
			[.209677, .300301],
			[.572581, .753477],
			[1, 1]
		]
	},
	{
		name: "konica minolta like",
		maker: "MINOLTA",
		model: "",
		filter: !1,
		nodes: [
			[0, 0],
			[.020161, .010322],
			[.112903, .167742],
			[.5, .711291],
			[.899194, .956855],
			[1, 1]
		]
	},
	{
		name: "samsung like",
		maker: "SAMSUNG",
		model: "",
		filter: !1,
		nodes: [
			[0, 0],
			[.040323, .029677],
			[.133065, .232258],
			[.447581, .747581],
			[.842742, .967742],
			[1, 1]
		]
	},
	{
		name: "fujifilm like",
		maker: "FUJIFILM",
		model: "",
		filter: !1,
		nodes: [
			[0, 0],
			[.028226, .029677],
			[.104839, .232258],
			[.387097, .747581],
			[.754032, .967742],
			[1, 1]
		]
	},
	{
		name: "nokia like",
		maker: "Nokia",
		model: "",
		filter: !1,
		nodes: [
			[0, 0],
			[.041825, .020161],
			[.117871, .153226],
			[.319392, .5],
			[.638783, .842742],
			[1, 1]
		]
	}
];
function tn(e, t) {
	let n = (e) => e.replace(/[\\^$.*+?()[\]{}|/-]/g, (e) => `\\${e}`), r = [...e].map((e) => e === "%" ? ".*" : e === "_" ? "." : n(e)).join("");
	return RegExp(`^${r}$`, "is").test(t);
}
function nn(e, t, n) {
	return !e.filter || (e.maker === "" || tn(e.maker, t)) && (e.model === "" || tn(e.model, n));
}
function rn(e, t) {
	let n = t.replace(/%/g, "*").replace(/_/g, ".");
	try {
		return RegExp(`^(?:${n})`, "i").test(e);
	} catch {
		return !1;
	}
}
function an(e, t, n) {
	for (let r = e.length - 1; r > 0; r--) {
		let i = e[r];
		if (rn(t.maker, i.maker) && rn(t.model, i.model) || n && rn(n.maker, i.maker) && rn(n.model, i.model)) return i;
	}
	return null;
}
var on = {
	shadow_lift: 0,
	highlight_gain: 0,
	ucs_saturation_balance: 0,
	saturation_boost: 0,
	gamut_strength: 0,
	highlight_corr: 0,
	color_space: 0,
	color_look: 0,
	look_opacity: 0,
	use_rolloff: 0,
	contrast_brilliance_power: 0,
	purity_boost: 0,
	gamut_threshold_c: 0,
	gamut_threshold_m: 0,
	gamut_threshold_y: 0,
	gamut_limit_c: 0,
	gamut_limit_m: 0,
	gamut_limit_y: 0
};
function sn(e) {
	return {
		...W(e.nodes),
		curve_type: 0,
		exposure_fusion: 0,
		exposure_stops: 1,
		exposure_bias: 1,
		preserve_colors: 1,
		workflow_mode: 0,
		...on
	};
}
function cn(e) {
	let t = an($t, e) ?? an(en, e) ?? en[0], n = k;
	return {
		...sn(t),
		color_space: n.color_space,
		contrast_brilliance_power: n.contrast_brilliance_power,
		gamut_threshold_c: n.gamut_threshold_c,
		gamut_threshold_m: n.gamut_threshold_m,
		gamut_threshold_y: n.gamut_threshold_y,
		gamut_limit_c: n.gamut_limit_c,
		gamut_limit_m: n.gamut_limit_m,
		gamut_limit_y: n.gamut_limit_y,
		color_look: 0,
		look_opacity: 1
	};
}
//#endregion
//#region src/panel/model.ts
var K = (e) => x(O, te(it, e)), q = (e) => T(it, w(O, e));
S(O);
var ln = [
	{
		value: "kinematic",
		label: "Kinematic",
		mode: 1
	},
	{
		value: "dynamic",
		label: "Dynamic",
		mode: 2
	},
	{
		value: "cinematic",
		label: "Cinematic DRT",
		mode: 3
	},
	{
		value: "display",
		label: "Display (camera curve)",
		mode: 0
	}
], un = "defaultMethod", dn = "cinematic", fn = (e) => ln.some((t) => t.value === e);
function pn(e, t) {
	if (e === "display") return cn(t);
	let n = ln.find((t) => t.value === e)?.mode ?? 3;
	return {
		...k,
		workflow_mode: n,
		shadow_lift: n === 3 ? 0 : 1
	};
}
function mn(e, t) {
	return e.workflow_mode > 0 ? {
		...W(Zt),
		curve_type: 0
	} : {
		...hn(cn(t)),
		curve_type: 0
	};
}
var hn = (e) => {
	let t = {};
	for (let [n, r] of Object.entries(e)) (n === "node_count" || /^n\d+[xy]$/.test(n)) && (t[n] = r);
	return t;
};
function gn(e) {
	let t = e.workflow_mode >= 1;
	return {
		preserveColours: !t,
		highlightGain: t,
		shadowLift: t && e.workflow_mode !== 3,
		contrast: e.workflow_mode === 3,
		saturation: t,
		highlightCorr: t,
		rolloff: t,
		gamut: t,
		lookOpacity: e.color_look > 0,
		fusionDetail: e.exposure_fusion !== 0
	};
}
function _n(e, t) {
	return e === "shadow_lift" ? t.workflow_mode === 3 ? 0 : 1 : k[e];
}
function vn(e, t, n) {
	let r = { ...t }, i = t.workflow_mode;
	i !== void 0 && i !== e.workflow_mode && i >= 1 && (r.preserve_colors = 0, e.workflow_mode === 0 && (Object.assign(r, {
		shadow_lift: i === 3 ? 0 : 1,
		highlight_gain: 1,
		contrast_brilliance_power: 1,
		ucs_saturation_balance: .2,
		saturation_boost: 0,
		color_look: 0,
		look_opacity: 1,
		...W(Zt),
		curve_type: 0
	}), i === 3 && (r.use_rolloff = 0)), i === 3 && e.workflow_mode !== 3 ? Object.assign(r, {
		shadow_lift: 0,
		use_rolloff: 0
	}) : e.workflow_mode === 3 && i !== 3 && (r.shadow_lift = 1));
	let a = n;
	return t.color_look !== void 0 && t.color_look !== e.color_look && t.color_look > 0 && !a && (r.look_opacity = 1, a = !0), {
		patch: r,
		lookPicked: a
	};
}
function yn(e, t = 400) {
	let n = null, r = () => {
		n = null, e();
	};
	return {
		touch() {
			n !== null && clearTimeout(n), n = setTimeout(r, t);
		},
		flush() {
			n !== null && (clearTimeout(n), r());
		},
		cancel() {
			n !== null && clearTimeout(n), n = null;
		}
	};
}
function bn(e) {
	let t = e.deltaY === 0 ? e.deltaX : e.deltaY, n = e.deltaMode === 1 ? t * 16 : e.deltaMode === 2 ? t * 120 : t;
	return n === 0 ? 0 : -n;
}
var xn = 100, Sn = 33;
function Cn() {
	let e = 0;
	return {
		push(t) {
			let n = bn(t);
			if (Math.abs(n) >= Sn) return e = 0, Math.sign(n) * Math.max(1, Math.round(Math.abs(n) / xn));
			(n > 0 && e < 0 || n < 0 && e > 0) && (e = 0), e += n;
			let r = Math.trunc(e / xn) || 0;
			return e -= r * xn, r;
		},
		reset() {
			e = 0;
		}
	};
}
//#endregion
//#region src/panel/store.ts
var wn = null;
function Tn() {
	wn = B().stores.create((e) => ({
		selected: -1,
		lastSelected: -1,
		slidersVisible: !1,
		graphScale: 0,
		picked: null,
		pickArea: null,
		mode: null,
		cursor: null,
		view: {
			rect: null,
			nonce: 0
		},
		setSelected: (t) => e((e) => t >= 0 ? {
			selected: t,
			lastSelected: t
		} : {
			selected: t,
			lastSelected: e.selected >= 0 ? e.selected : e.lastSelected
		}),
		setSlidersVisible: (t) => e({ slidersVisible: t }),
		setGraphScale: (t) => e({ graphScale: t }),
		setPicked: (t, n = null) => e({
			picked: t,
			pickArea: n
		}),
		setMode: (t) => e(t === "pick" ? {
			mode: t,
			cursor: null
		} : {
			mode: t,
			cursor: null,
			picked: null,
			pickArea: null
		}),
		setCursor: (t) => e({ cursor: t }),
		setView: (t) => e({ view: t }),
		reset: () => e({
			selected: -1,
			lastSelected: -1,
			picked: null,
			pickArea: null,
			mode: null,
			cursor: null
		})
	}));
}
var En = () => wn !== null;
function J() {
	if (!wn) throw Error("[base-curve] store() called before activate()");
	return wn;
}
var Dn = "Base Curve scroll", On = {
	encoding: "linear",
	primaries: "rec2020"
}, kn = mt(), An = -Infinity, jn = yn(() => void Rn(), 250), Y = null;
function Mn(e) {
	let t = J().getState().view.nonce, n = e.previewParams ?? e.params, r = e.previewParamBag ?? e.paramBag;
	if (Y && Y.params === n && Y.bag === r && Y.photo === e.photoId && Y.nonce === t) return Y.key;
	let i = pt(e, t);
	return Y = {
		params: n,
		bag: r,
		photo: e.photoId,
		nonce: t,
		key: i
	}, i;
}
function Nn() {
	let e = kn.peek(Mn(B().stores.useDevelopStore.getState()));
	return e && e.nonce === J().getState().view.nonce ? e : null;
}
async function Pn(e = !1) {
	let t = B(), n = t.develop.captureFloatFrame, { rect: r, nonce: i } = J().getState().view;
	if (!n || !r) return null;
	let a = t.stores.useDevelopStore.getState();
	if (!a.photoId) return null;
	let o = Mn(a);
	try {
		let t = a.previewParamBag ? {
			point: "scene",
			space: On,
			paramBag: a.previewParamBag
		} : {
			point: "scene",
			space: On
		};
		return await kn.ensure(o, r, i, () => n(a.previewParams ?? a.params, t), e);
	} catch {
		return null;
	}
}
function Fn() {
	jn.cancel(), kn.clear(), An = -Infinity;
}
function In() {
	An = Date.now();
	let { mode: e, cursor: t, pickArea: n, setCursor: r } = J().getState();
	e === "hover" && t ? (t.abscissa !== null && r({
		local: t.local,
		abscissa: null
	}), jn.touch()) : e === "pick" && n && jn.touch();
}
function Ln() {
	Date.now() - An >= 250 ? Rn() : jn.touch();
}
async function Rn() {
	let e = B().stores.useDevelopStore, t = e.getState().photoId, n = await Pn();
	if (!n || e.getState().photoId !== t) return;
	let { mode: r, cursor: i, setCursor: a } = J().getState();
	Un(n), r === "hover" && i && a({
		local: i.local,
		abscissa: zn(n, i.local)
	});
}
var zn = (e, t) => {
	let n = ht(t, e.rect);
	return n ? vt(gt(e.frame, n.u, n.v, n.u, n.v)) : null;
}, Bn = (e, t, n) => e.toImage ? e.toImage(n.x, n.y) : {
	x: (n.x - t.x) / t.w,
	y: (n.y - t.y) / t.h
}, Vn = (e, t, n) => e.toScreen ? e.toScreen(n.x, n.y) : {
	x: t.x + n.x * t.w,
	y: t.y + n.y * t.h
};
function Hn(e, t, n) {
	let r = ht(t, e.rect), i = ht(n, e.rect, !0);
	return r && i ? _t(gt(e.frame, r.u, r.v, i.u, i.v)) : null;
}
function Un(e) {
	let { mode: t, pickArea: n, view: r, setPicked: i } = J().getState();
	if (t !== "pick" || !n || e.nonce !== r.nonce) return;
	let a = Hn(e, Vn(r, e.rect, n.from), Vn(r, e.rect, n.to));
	a !== null && i(a, n);
}
function Wn(e) {
	let t = B(), { useRef: n, useState: r } = t.react, i = n(null), [a, o] = r(null), s = (e) => t.develop.framePoint(e.currentTarget, e.clientX, e.clientY), c = async (e, n) => {
		let r = t.stores.useDevelopStore, i = r.getState().photoId, a = await Pn(!0), { mode: o, view: s, setPicked: c } = J().getState();
		if (!a || o !== "pick" || a.nonce !== s.nonce || r.getState().photoId !== i) return;
		let l = ht(n, a.rect, !0);
		if (!l) return;
		let u = {
			x: a.rect.x + l.u * a.rect.w,
			y: a.rect.y + l.v * a.rect.h
		}, d = Hn(a, e, u);
		d !== null && c(d, {
			from: Bn(s, a.rect, e),
			to: Bn(s, a.rect, u)
		});
	}, l = (e) => {
		if (e.button !== 0) return;
		let t = s(e);
		i.current = t, o({
			x0: t.x,
			y0: t.y,
			x1: t.x,
			y1: t.y
		}), e.currentTarget.setPointerCapture?.(e.pointerId);
	}, u = (e) => {
		let t = i.current;
		if (!t) return;
		let n = s(e);
		o({
			x0: t.x,
			y0: t.y,
			x1: n.x,
			y1: n.y
		});
	}, d = (e) => {
		let t = i.current;
		i.current = null, o(null), t && c(t, s(e));
	}, f = {
		position: "absolute",
		inset: 0,
		cursor: t.cursors.resolve("pick"),
		touchAction: "none"
	}, p = a && (Math.abs(a.x1 - a.x0) > 2 || Math.abs(a.y1 - a.y0) > 2) ? a : null;
	return V("div", {
		"data-testid": "bc-pick",
		style: f,
		onPointerDown: l,
		onPointerMove: u,
		onPointerUp: d,
		onLostPointerCapture: () => (i.current = null, o(null))
	}, p ? V("div", { style: {
		position: "absolute",
		left: Math.min(p.x0, p.x1),
		top: Math.min(p.y0, p.y1),
		width: Math.abs(p.x1 - p.x0),
		height: Math.abs(p.y1 - p.y0),
		border: "1px dashed rgb(255, 170, 60)",
		pointerEvents: "none"
	} }) : null);
}
function Gn(e) {
	let t = B(), { useEffect: n, useRef: r } = t.react, i = t.stores.useDevelopStore, a = J(), o = a((e) => e.cursor), s = i((e) => e.paramBag), c = r(null), l = r(Cn()).current, u = r(!1), d = r(yn(() => {
		l.reset(), u.current && (u.current = !1, i.getState().commitEdit(Dn));
	}, 400)).current;
	n(() => () => d.flush(), []), n(() => {
		let e = c.current;
		if (!e) return;
		let t = (e) => {
			if (e.ctrlKey || e.metaKey) return;
			let t = J().getState().cursor;
			if (!t || t.abscissa === null || e.deltaX === 0 && e.deltaY === 0) return;
			e.preventDefault(), e.stopPropagation(), d.touch();
			let n = l.push(e);
			for (let e = 0; e < Math.abs(n); e++) {
				let e = K(i.getState().paramBag), r = Jt(G(e), e.curve_type, t.abscissa, Math.sign(n) * Wt, J().getState().graphScale);
				if (!r) break;
				i.getState().setDynParams(q(W(r.nodes))), J().getState().setSelected(r.selected), u.current = !0;
			}
		};
		return e.addEventListener("wheel", t, { passive: !1 }), () => e.removeEventListener("wheel", t);
	}, []);
	let f = (e) => {
		let n = t.develop.framePoint(e.currentTarget, e.clientX, e.clientY), r = Nn();
		a.getState().setCursor({
			local: n,
			abscissa: r ? zn(r, n) : null
		}), r || Ln();
	}, p = K(s), m = o && o.abscissa !== null ? Xt(Yt(G(p), p.curve_type, o.abscissa)) : null;
	return V("div", {
		ref: c,
		"data-testid": "bc-hover",
		style: {
			position: "absolute",
			inset: 0,
			cursor: t.cursors.resolve("crosshair")
		},
		onPointerMove: f,
		onPointerLeave: () => a.getState().setCursor(null)
	}, o && m ? V("div", {
		"data-testid": "bc-hover-readout",
		style: {
			position: "absolute",
			left: o.local.x + 14,
			top: o.local.y + 14,
			padding: "1px 5px",
			borderRadius: 3,
			fontSize: 10,
			fontFamily: "sans-serif",
			background: "rgba(0, 0, 0, 0.8)",
			color: "rgb(255, 255, 255)",
			pointerEvents: "none",
			whiteSpace: "nowrap"
		}
	}, m) : null);
}
function Kn(e) {
	let t = J()((e) => e.mode);
	return t === "pick" ? V(Wn, e) : t === "hover" ? V(Gn, e) : null;
}
var qn = {
	overlay: Kn,
	zoomable: !0,
	onEscape: () => J().getState().setMode(null)
};
function Jn() {
	return J().subscribe((e, t) => {
		e.mode !== null != (t.mode !== null) && B().develop.setCanvasTool(e.mode ? qn : null);
	});
}
var Yn = (e) => e === "develop" || new URLSearchParams(window.location.search).get("detached") === "develop";
function Xn() {
	let e = B(), { useEffect: t, useRef: n } = e.react, r = e.stores.useDevelopStore, i = e.develop.useDevelopOverlay(), a = e.stores.useUIStore((e) => e.activeModule), o = r((e) => e.photoId), s = r((e) => e.params.displayTransform);
	e.stores.usePipelineStore((e) => e.activeId);
	let c = r((e) => e.params), l = r((e) => e.paramBag), u = J()((e) => e.mode), d = e.develop.useCanvasToolHeld(), f = n(null), p = Yn(a) && o !== null && e.pipelines.effectiveId(s) === "base-curve.transform";
	return t(() => {
		J().getState().setView({
			rect: i.rect,
			nonce: i.nonce,
			toScreen: i.toScreen,
			toImage: i.toImage
		});
	}, [
		i.rect,
		i.nonce,
		i.toScreen,
		i.toImage
	]), t(() => {
		J().getState().reset(), Fn();
	}, [o]), t(() => {
		u && (!d || !p) && J().getState().setMode(null);
	}, [
		u,
		d,
		p
	]), t(() => () => {
		J().getState().mode && J().getState().setMode(null);
	}, []), t(() => {
		u || Fn();
	}, [u]), t(() => {
		let e = Mn(r.getState()), t = f.current === null, n = e !== f.current;
		f.current = e, n && !t && In();
	}, [
		i.nonce,
		i.rect,
		c,
		l
	]), null;
}
//#endregion
//#region src/panel/auto.ts
var X = Math.fround;
function Zn(e) {
	let t = /* @__PURE__ */ new Uint32Array(256), n = X(2.2);
	for (let r = 0; r + 3 < e.length; r += 4) {
		let i = X(X(e[r] / 255) ** +n), a = X(X(e[r + 1] / 255) ** +n), o = X(X(e[r + 2] / 255) ** +n), s = X(X(X(X(.2126) * i) + X(X(.7152) * a)) + X(X(.0722) * o)), c = Math.trunc(X(s * 255));
		t[c < 0 ? 0 : c > 255 ? 255 : c]++;
	}
	return t;
}
function Qn(e, t, n) {
	let r = t ? 5 : 3, i = (t ? [
		.05,
		.18,
		.5,
		.82,
		.95
	] : [
		.05,
		.5,
		.95
	]).map(X), a = (t ? [
		.035,
		.15,
		.45,
		.75,
		.9
	] : [
		.035,
		.5,
		.95
	]).map(X), o = Array.from({ length: r + 2 }, () => [0, 0]);
	o[r + 1] = [1, 1];
	let s = 0;
	for (let t = 0; t < 256; t++) s += e[t];
	if (s === 0) {
		for (let e = 0; e < r; e++) o[e + 1] = [a[e], a[e]];
		return o;
	}
	n && (a = (t ? [
		.21,
		.4,
		.63,
		.8,
		.85
	] : [
		.2,
		.7,
		.96
	]).map(X));
	let c = 0, l = 0;
	for (let u = 0; u < 256 && l < r; u++) {
		c += e[u];
		let d = X(X(c) / X(s));
		for (; l < r && d >= i[l];) {
			let e = X(t ? l <= 3 ? .6 : .4 : n ? .45 : .3), r = X(X(u) / 255), i = X(a[l] + X(X(r - a[l]) * e));
			l > 0 && i <= o[l][0] ? i = X(o[l][0] + X(.01)) : l === 0 && i <= 0 && (i = X(.01)), o[l + 1] = [Math.min(i, X(.99)), a[l]], l++;
		}
	}
	for (; l < r; l++) {
		let e = o[l][0];
		o[l + 1] = [X(e + X(X(1 - e) / X(r + 1 - l))), a[l]];
	}
	return o;
}
function $n(e, t, n) {
	return {
		...W(Qt(Qn(e, t, n))),
		curve_type: 2
	};
}
async function er(e) {
	let t = await createImageBitmap(e, {
		colorSpaceConversion: "none",
		imageOrientation: "none"
	});
	try {
		let { width: e, height: n } = t, r = new OffscreenCanvas(e, n).getContext("2d", { willReadFrequently: !0 });
		return r ? (r.drawImage(t, 0, 0), {
			data: r.getImageData(0, 0, e, n).data,
			width: e,
			height: n
		}) : null;
	} finally {
		t.close();
	}
}
//#endregion
//#region src/panel/controls.ts
var Z = (e, t, n, r, i, a) => ({
	key: e,
	label: t,
	unit: "%",
	scale: 100,
	offset: 0,
	min: n * 100,
	max: r * 100,
	step: i,
	tip: a
}), tr = {
	look_opacity: Z("look_opacity", "Look opacity", 0, 1, 1, "Adjust the strength of the selected colour look."),
	highlight_gain: {
		key: "highlight_gain",
		label: "Highlight gain",
		unit: "%",
		scale: 100,
		offset: -100,
		min: -75,
		max: 75,
		step: 1,
		tip: "Adjusts the gain before tone mapping.\nHigher values push more data into highlights compression."
	},
	shadow_lift: {
		key: "shadow_lift",
		label: "Shadow correction",
		unit: "%",
		scale: 100,
		offset: -100,
		min: -75,
		max: 75,
		step: 1,
		tip: "Adjusts the shadows brightness.\nPositive values lift shadows, while negative values darken them."
	},
	contrast_brilliance_power: {
		key: "contrast_brilliance_power",
		label: "Contrast",
		unit: "%",
		scale: 400,
		offset: -400,
		min: -100,
		max: 100,
		step: 1,
		tip: "Adjust the brilliance contrast in Oklab space for the cinematic DRT."
	},
	exposure_stops: {
		key: "exposure_stops",
		label: "Exposure shift",
		scale: 1,
		offset: 0,
		min: .01,
		max: 4,
		step: .001,
		tip: "How many stops to shift the individual exposures apart."
	},
	exposure_bias: {
		key: "exposure_bias",
		label: "Exposure bias",
		scale: 1,
		offset: 0,
		min: -1,
		max: 1,
		step: .001,
		tip: "Whether to shift exposure up or down (-1: reduce highlight, +1: reduce shadows)."
	},
	saturation_boost: Z("saturation_boost", "Saturation boost UCS", -1, 1, 1, "Globally boost or reduce colour saturation within the UCS colour space."),
	ucs_saturation_balance: Z("ucs_saturation_balance", "Balance saturation UCS", -.75, .75, 1, "Balances saturation between shadows and highlights (JzAzBz in modes 1 & 2, Oklab in mode 3).\nMove right to boost shadow saturation while taming highlights.\nMove left to boost highlight saturation while taming shadows.\nIdeal for making dark colours pop without clipping speculars."),
	highlight_corr: Z("highlight_corr", "Highlight hue/sat", -1, 1, .1, "Corrects hue and saturation in highlights to mitigate colour shifts\n(e.g. salmon sunsets or magenta blues)."),
	use_rolloff: Z("use_rolloff", "Highlight roll-off", 0, 1, 1, "Desaturate highlights progressively starting at 80% to avoid colour clipping artifacts."),
	gamut_strength: Z("gamut_strength", "Compression smoothness", 0, 1, .1, "Defines how high in the highlights the compression starts.\nLower values keep more saturation but may clip;\nhigher values create a professional roll-off\nin the brightest colours without affecting midtones."),
	purity_boost: Z("purity_boost", "Purity boost", -.5, 1, .5, "Boosts colour purity after gamut compression.\nStays within gamut via hue-preserving clamp.\nNegative values add extra compression."),
	gamut_threshold_c: Z("gamut_threshold_c", "Threshold cyan", 0, 1, .5, "Percentage of core gamut to protect from compression.\nHigher values protect more colours but may leave out-of-gamut colours unhandled."),
	gamut_threshold_m: Z("gamut_threshold_m", "Threshold magenta", 0, 1, .5, "Protect core gamut for magenta/green hues."),
	gamut_threshold_y: Z("gamut_threshold_y", "Threshold yellow", 0, 1, .5, "Protect core gamut for yellow/blue hues."),
	gamut_limit_c: Z("gamut_limit_c", "Limit cyan", 0, 1, .5, "Distance limit for cyan/red channel compression.\nHigher values compress more, creating more saturated results."),
	gamut_limit_m: Z("gamut_limit_m", "Limit magenta", 0, 1, .5, "Distance limit for magenta/green channel."),
	gamut_limit_y: Z("gamut_limit_y", "Limit yellow", 0, 1, .5, "Distance limit for yellow/blue channel.")
}, nr = (e, t) => t * e.scale + e.offset, rr = (e, t) => (t - e.offset) / e.scale, ir = (e) => e.charAt(0).toUpperCase() + e.slice(1), ar = {
	key: "preserve_colors",
	label: "Preserve colours",
	tip: "Method to preserve colours when applying contrast.",
	options: ie.map(ir)
}, or = {
	key: "workflow_mode",
	label: "Workflow mode",
	tip: "Tone mapping method applied after the curve.",
	options: j.map(ir)
}, sr = {
	key: "color_look",
	label: "Colour look",
	tip: "Apply a colour style: neutral (none), portrait (skin tones), nature (landscapes), vibrant, blue sky (depth), soft (organic), bright atmosphere, or warm/cool artistic tints.",
	options: M.map(ir)
}, cr = {
	key: "exposure_fusion",
	label: "Fusion",
	tip: "Fuse this image stopped up/down a couple of times with itself, to compress high dynamic range. Expose for the highlights before use.",
	options: oe.map(ir)
}, lr = "Exposure fusion operates in linear scene-referred space as a luminance normalization step,\nproviding a stable radiometric reference prior to the final tone-mapping curve.\nIt does not perform HDR blending nor exposure compensation.", ur = {
	key: "color_space",
	label: "Colour space",
	tip: "Select the colour space for luminance calculation.\nThis affects how brightness is computed for tone-mapping.\nIt does NOT control gamut compression - use the separate sliders for that.\n\nsRGB (Rec.709): standard coefficients, narrow gamut\nAdobeRGB: medium gamut coefficients\nRec.2020: widest gamut, recommended for HDR/ACES workflows",
	options: ae
}, dr = "The method \"Use Base Curve\" and Reset start from.", fr = "This section controls gamut compression to manage out-of-gamut colours in the scene methods.\nIt is particularly suited to the kinematic and dynamic methods, which work in the JzAzBz UCS colour space.\nThe cinematic DRT needs no gamut handling, as it is already processed in Oklab space,\nbut the sliders here remain available and functional.", pr = {
	x: "Horizontal position of the selected node on the curve (0% = left, 100% = right).",
	y: "Vertical position of the selected node on the curve (0% = bottom, 100% = top)."
}, mr = "Log scale of the graph: 0 is linear, and higher values spread out the shadows.", hr = "Abscissa: input, ordinate: output. Works on RGB channels.\nDrag a node to move it, drag on empty space to add one, Ctrl+click to add one on the curve, right-click to delete a node, double-click to reset the curve.", Q = {
	auto: "Calculate a curve automatically from the camera's embedded preview: 5 nodes, or 7 in the display method.",
	bright: "Calculate a curve for bright or high-key scenes from the camera's embedded preview.",
	pick: "Pick luminance from the image to show on the curve. Click for a point, or drag for an area.",
	hover: "Adjust the curve directly on the image.\nMove the pointer over the image and use the scroll wheel.\nA node is added automatically at the nearest position.",
	nodes: "Show or hide the node position sliders below the curve graph.",
	noPreview: "This photo has no embedded preview to calculate a curve from.",
	noApi: "This version of Safelight can't read a photo's embedded preview."
};
//#endregion
//#region src/panel/Graph.ts
function gr(e) {
	let t = getComputedStyle(e).backgroundColor.match(/\d+(?:\.\d+)?/g);
	return !t || (Number(t[0]) + Number(t[1]) + Number(t[2])) / 765 < .5 ? {
		fg: "rgba(235, 235, 235, 0.92)",
		faint: "rgba(235, 235, 235, 0.2)",
		pick: "rgb(255, 170, 60)"
	} : {
		fg: "rgba(25, 25, 25, 0.9)",
		faint: "rgba(25, 25, 25, 0.2)",
		pick: "rgb(200, 100, 0)"
	};
}
function _r(e, t, n, r, i) {
	let a = Ct(t, n), o = (e, t) => Tt(e, t, a), s = (t, n, r, i) => {
		e.beginPath(), e.moveTo(t, n), e.lineTo(r, i), e.stroke();
	};
	e.clearRect(0, 0, t, n), e.strokeStyle = r.faint, e.lineWidth = 1;
	for (let e = 0; e <= 4; e++) {
		let t = H(e / 4, i.scale), n = o(t, 0), r = o(t, 1);
		s(n.x, n.y, r.x, r.y);
		let a = o(0, t), c = o(1, t);
		s(a.x, a.y, c.x, c.y);
	}
	let c = o(0, 0), l = o(1, 1);
	if (s(c.x, c.y, l.x, l.y), i.picked !== null && i.picked > 0) {
		let t = o(H(Math.min(i.picked, 1), i.scale), 0), n = o(H(Math.min(i.picked, 1), i.scale), 1);
		e.strokeStyle = r.pick, e.lineWidth = 1.5, s(t.x, t.y, n.x, n.y);
	}
	if (e.strokeStyle = r.fg, e.lineWidth = 1.5, e.beginPath(), Ht(i.nodes, i.type).forEach(([t, n], r) => {
		let a = o(H(t, i.scale), H(n, i.scale));
		r === 0 ? e.moveTo(a.x, a.y) : e.lineTo(a.x, a.y);
	}), e.stroke(), e.fillStyle = r.fg, e.lineWidth = 1.5, i.nodes.forEach((t, n) => {
		let r = Et(t, i.scale), a = o(r.gx, r.gy);
		e.beginPath(), e.arc(a.x, a.y, n === i.selected ? 5 : 3, 0, 2 * Math.PI), n === i.selected ? e.fill() : e.stroke();
	}), i.cursor !== null) {
		let t = H(i.cursor, i.scale), n = o(t, 0), a = o(t, 1);
		e.strokeStyle = r.fg, e.lineWidth = 1, s(n.x, n.y, a.x, a.y);
		let c = o(t, H(Ut(i.nodes, i.type, i.cursor), i.scale));
		e.beginPath(), e.arc(c.x, c.y, 4, 0, 2 * Math.PI), e.stroke();
	}
	i.selected >= 0 && i.selected < i.nodes.length && (e.font = "10px sans-serif", e.fillStyle = r.fg, e.textAlign = "right", e.textBaseline = "bottom", e.fillText(Vt(i.nodes[i.selected]), a.x + a.w - 4, a.y + a.h - 4));
}
function vr({ camera: e }) {
	let t = B(), { useEffect: n, useLayoutEffect: r, useRef: i, useState: a } = t.react, o = t.develop.useParamScope(), s = J(), c = s((e) => e.selected), l = s((e) => e.graphScale), u = s((e) => e.picked), d = s((e) => e.cursor), f = K(o.getParams()), p = G(f), [m, h] = a(240), [ee, g] = a(0), [_, v] = a(!1), y = i(null), b = i(null), x = i(null), S = i(!1), C = i(!1), w = i(null), T = i(o);
	T.current = o;
	let te = i(Cn()).current, E = i(yn(() => T.current.commit("Curve"))).current, D = m;
	n(() => {
		let e = y.current;
		if (!e || typeof ResizeObserver > "u") return;
		let t = new ResizeObserver((e) => {
			let t = Math.round(e[0].contentRect.width);
			t > 40 && h(t);
		});
		return t.observe(e), () => t.disconnect();
	}, []), n(() => t.stores.useThemeStore.subscribe((e, t) => {
		e.activeId !== t.activeId && g((e) => e + 1);
	}), []), n(() => () => E.flush(), []);
	let ne = c >= 0 && c < p.length ? c : -1, re = d?.abscissa ?? null;
	r(() => {
		let e = b.current;
		if (!e) return;
		let t = window.devicePixelRatio || 1, n = Math.round(m * t), r = Math.round(D * t);
		e.width !== n && (e.width = n), e.height !== r && (e.height = r);
		let i = e.getContext("2d");
		i && (i.setTransform(t, 0, 0, t, 0, 0), w.current?.epoch !== ee && (w.current = {
			epoch: ee,
			ink: gr(e)
		}), _r(i, m, D, w.current.ink, {
			nodes: p,
			type: f.curve_type,
			scale: l,
			selected: ne,
			picked: u,
			cursor: re
		}));
	});
	let O = (e, t, n) => {
		let r = e.getBoundingClientRect();
		return wt(r.width > 0 ? (t - r.left) * m / r.width : t, r.height > 0 ? (n - r.top) * D / r.height : n, Ct(m, D));
	}, k = (e) => O(e.currentTarget, e.clientX, e.clientY), A = (e) => {
		T.current.setParams(q(W(e.nodes))), J().getState().setSelected(e.selected);
	}, j = () => {
		let e = K(T.current.getParams());
		return {
			nodes: G(e),
			type: e.curve_type,
			mode: e.workflow_mode,
			p: e
		};
	}, ie = (e) => e < 0 ? 0 : e > 1 ? 1 : e, M = (e) => J().getState().setSelected(e), ae = () => {
		let { selected: e, lastSelected: t } = J().getState(), n = j().nodes.length;
		n === 0 || e >= 0 && e < n || M(t >= 0 && t < n ? t : zt(n));
	}, oe = (e) => {
		if (e.button !== 0) return;
		let t = k(e), { nodes: n, type: r } = j(), i = Dt(n, t.mx, t.my, l);
		if (i !== J().getState().selected && M(i), C.current = !0, e.currentTarget.focus({ preventScroll: !0 }), C.current = !1, e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && i === -1 && n.length < 20) {
			let e = St(ie(t.mx), l), i = Lt(n, e, Ut(n, r, e));
			i && (A(i), T.current.commit("Add node"));
			return;
		}
		e.currentTarget.setPointerCapture?.(e.pointerId), x.current = {
			from: t,
			moved: !1
		};
	}, se = (e) => {
		let t = k(e), { nodes: n } = j(), r = x.current;
		if (S.current = !0, !r || !(e.buttons & 1)) {
			let e = Dt(n, t.mx, t.my, l);
			e !== J().getState().selected && M(e);
			return;
		}
		let i = J().getState().selected;
		if (i >= 0 && i < n.length) {
			let e = It(n[i], r.from, t, l);
			A(Mt(n, i, e.dx, e.dy)), r.moved = !0;
		} else if (i === -1 && n.length < 20) {
			let e = kt(n, St(ie(t.mx), l), St(ie(t.my), l));
			e && (A(e), r.moved = !0);
		}
		r.from = t;
	}, ce = () => {
		let e = x.current;
		x.current = null, e?.moved && T.current.commit("Curve");
	}, N = (e) => {
		e.preventDefault();
		let { nodes: t } = j(), n = J().getState().selected;
		if (n < 0 || n >= t.length) return;
		let r = Rt(t, n);
		A(r), T.current.commit(n === 0 || n === t.length - 1 ? "Reset node" : "Delete node");
	}, le = () => {
		let { p: t } = j();
		T.current.setParams(q(mn(t, e)));
		let n = K(T.current.getParams()).node_count;
		J().getState().setSelected(zt(n)), T.current.commit("Reset curve");
	}, ue = (e, t) => {
		let { nodes: n } = j(), r = J().getState().selected;
		return r < 0 || r >= n.length ? !1 : (A(Nt(n, r, e, t)), E.touch(), !0);
	};
	return n(() => {
		let e = b.current;
		if (!e) return;
		let t = (t) => {
			if (!t.shiftKey || t.ctrlKey || t.metaKey || t.altKey || bn(t) === 0) return;
			let { nodes: n } = j(), r = O(e, t.clientX, t.clientY), i = Dt(n, r.mx, r.my, l), a = i >= 0 ? i : document.activeElement === e ? J().getState().selected : -1;
			if (a < 0 || a >= n.length) return;
			t.preventDefault(), t.stopPropagation(), a !== J().getState().selected && M(a);
			let o = te.push(t);
			o !== 0 && ue(0, o * xt);
		};
		return e.addEventListener("wheel", t, { passive: !1 }), () => e.removeEventListener("wheel", t);
	}, [m, l]), V("div", {
		ref: y,
		style: { width: "100%" }
	}, V("canvas", {
		ref: b,
		role: "application",
		"aria-roledescription": "curve graph",
		tabIndex: 0,
		"aria-label": "Base curve",
		title: hr,
		style: {
			width: "100%",
			height: D,
			display: "block",
			borderRadius: 3,
			background: t.ui.tokens.surface0 ?? "var(--color-surface-0)",
			touchAction: "none",
			outline: _ ? `1px solid ${t.ui.tokens.textPrimary}` : "none",
			outlineOffset: 1,
			cursor: t.cursors.resolve("crosshair")
		},
		onPointerDown: oe,
		onPointerMove: se,
		onPointerUp: ce,
		onLostPointerCapture: ce,
		onPointerLeave: () => {
			S.current = !1, E.flush(), !x.current && document.activeElement !== b.current && J().getState().setSelected(-1);
		},
		onFocus: () => {
			C.current || (v(!0), ae());
		},
		onBlur: () => {
			v(!1), E.flush(), S.current || J().getState().setSelected(-1);
		},
		onContextMenu: N,
		onDoubleClick: le,
		onKeyDown: (e) => {
			if ((e.key === "[" || e.key === "]") && !e.ctrlKey && !e.altKey && !e.metaKey) {
				let t = j().nodes.length, n = J().getState().selected, r = n >= 0 && n < t ? n : -1;
				t > 0 && M(e.key === "]" ? Math.min(t - 1, r + 1) : Math.max(0, (r < 0 ? t : r) - 1)), e.preventDefault(), e.stopPropagation();
				return;
			}
			let t = xt * Bt(e), n = {
				ArrowUp: [0, t],
				ArrowDown: [0, -t],
				ArrowRight: [t, 0],
				ArrowLeft: [-t, 0]
			}[e.key];
			!n || e.altKey || e.metaKey || ue(n[0], n[1]) && (e.preventDefault(), e.stopPropagation());
		}
	}));
}
//#endregion
//#region src/panel/Panel.ts
var yr = "Base curve", br = "This photo uses another display transform. Switch to Base Curve to edit its settings here.", xr = "This photo uses the older processing, so Safelight's own highlight shoulder still runs before the transform. Use Update processing in Develop's status bar to give the transform the full range.", Sr = "This version of Safelight can't measure the scene before the display transform.", Cr = "Gamut and options", wr = "gamutOpen", Tr = (e) => (String(e).split(".")[1] ?? "").length, Er = (e, t) => Number(e.toFixed(Tr(t) + 1)), Dr = () => B().catalog.useActivePhoto();
function Or(e) {
	let t = B(), n = e?.exif, r = n?.cameraMake ?? "", i = n?.cameraModel ?? "";
	return t.react.useMemo(() => ({
		maker: r,
		model: i
	}), [r, i]);
}
function kr() {
	let e = B(), t = e.stores.useDevelopStore.getState().photoId, n = e.stores.useCatalogStore.getState().photos.find((e) => e.id === t)?.exif;
	return {
		maker: n?.cameraMake ?? "",
		model: n?.cameraModel ?? ""
	};
}
function Ar() {
	let e = B().settings.get(un, dn);
	return fn(e) ? e : dn;
}
function jr() {
	let e = B().stores.useDevelopStore.getState();
	e.setParam("displayTransform", it), e.setDynParams(q(pn(Ar(), kr()))), e.commitEdit("Display transform");
}
function Mr() {
	let e = B(), t = e.stores.useDevelopStore.getState();
	e.pipelines.effectiveId(t.params.displayTransform) === "base-curve.transform" && (t.setDynParams(q(pn(Ar(), kr()))), J().getState().setSelected(-1), t.commitEdit("Base Curve reset"));
}
function Nr() {
	let e = B().ui;
	return V(e.Stack, { gap: 8 }, V("p", { style: {
		margin: 0,
		color: e.tokens.textSecondary,
		fontSize: 11
	} }, br), V(e.Row, {
		gap: 6,
		wrap: !0
	}, V(e.Button, { onClick: jr }, "Use Base Curve")));
}
function Pr() {
	let e = B(), { useDevelopStore: t, usePipelineStore: n } = e.stores, r = t((e) => e.params.displayTransform), i = t((e) => e.params.processVersion), a = t((e) => e.photoId);
	return n((e) => e.activeId), e.pipelines.effectiveId(r) === "base-curve.transform" ? V(Br, {
		key: a,
		processVersion: i
	}) : V(Nr, null);
}
var Fr = () => typeof B().catalog?.embeddedPreview == "function", Ir = new Set(".nef .cr2 .cr3 .arw .arq .dng .orf .raf .pef .srw .rw2 .iiq .3fr .nrw .kdc .mos .mrw .erf .sr2 .x3f .srf .dcr .rwl .fff .gpr .mef .crw .raw .mdc".split(" ")), Lr = (e) => Ir.has(e.slice(e.lastIndexOf(".")).toLowerCase()), Rr = "Couldn't read this photo's embedded preview, so the curve is unchanged.";
function zr(e) {
	let t = B().ui;
	typeof t.notify == "function" && t.notify({
		message: e,
		tone: "warning"
	});
}
function Br({ processVersion: e }) {
	let t = B(), { useEffect: n, useRef: r, useState: i } = t.react, a = t.ui, o = t.stores.useDevelopStore, s = t.develop.useParamScope(), c = J(), l = c((e) => e.slidersVisible), u = c((e) => e.mode), d = c((e) => e.selected), f = c((e) => e.lastSelected), p = c((e) => e.graphScale), m = Dr(), h = Or(m), [, ee] = i(0), g = K(s.getParams()), _ = gn(g), v = r(g.color_look !== 0), y = typeof t.develop.captureFloatFrame == "function";
	n(() => () => {
		J().getState().mode && J().getState().setMode(null);
	}, []);
	let b = () => K(s.getParams()), x = (e, t, n = !0) => {
		let r = n ? vn(b(), e, v.current) : {
			patch: e,
			lookPicked: v.current
		};
		v.current = r.lookPicked, s.setParams(q(r.patch)), s.commit(t);
	}, S = async (e) => {
		let n = o.getState().photoId;
		if (!n) return;
		let r = () => {
			let e = o.getState();
			return e.photoId === n && t.pipelines.effectiveId(e.params.displayTransform) === "base-curve.transform";
		}, i = null;
		try {
			let e = await t.catalog.embeddedPreview(n);
			i = e ? await er(e) : null;
		} catch {
			i = null;
		}
		if (!r()) return;
		if (!i) return zr(Rr);
		let a = o.getState();
		a.setDynParams(q($n(Zn(i.data), K(a.paramBag).workflow_mode === 0, e))), c.getState().setSelected(-1), a.commitEdit(e ? "Automatic curve (bright scene)" : "Automatic curve");
	}, C = (e) => {
		let n = tr[e], r = Er(nr(n, g[e]), n.step);
		return V("div", {
			key: e,
			title: n.tip
		}, V(t.components.Slider, {
			label: n.unit ? `${n.label} (${n.unit})` : n.label,
			value: r,
			min: Math.min(n.min, r),
			max: Math.max(n.max, r),
			step: n.step,
			defaultValue: nr(n, _n(e, g)),
			onChange: (t) => s.setParams(q({ [e]: rr(n, t) })),
			onCommit: () => s.commit(n.label)
		}));
	}, w = (e, t, n = e.tip) => V(a.Field, {
		key: e.key,
		label: e.label
	}, V(a.Select, {
		ariaLabel: e.label,
		title: n,
		value: String(t),
		options: e.options.map((e, t) => ({
			value: String(t),
			label: e
		})),
		onChange: (t) => x({ [e.key]: Number(t) }, e.label)
	})), T = (e) => e.filter((e) => nn(e, h.maker, h.model)), te = () => {
		let e = (e, t) => ({
			value: `${e}:${t.name}`,
			label: t.name
		}), t = T($t);
		return V(a.Select, {
			key: "presets",
			ariaLabel: "Presets",
			placeholder: "Presets",
			value: "",
			groups: [...t.length ? [{
				title: "Camera",
				items: t.map((t) => e("camera", t))
			}] : [], {
				title: "Maker",
				items: en.map((t) => e("maker", t))
			}],
			onChange: (e) => {
				let t = [...$t.map((e) => ["camera", e]), ...en.map((e) => ["maker", e])].find(([t, n]) => `${t}:${n.name}` === e)?.[1];
				t && (v.current = !1, x(sn(t), `Base Curve preset: ${t.name}`, !1));
			}
		});
	}, E = Fr(), D = !E || !(m && Lr(m.filename)), ne = (e) => E ? D ? Q.noPreview : e : Q.noApi, re = (e) => c.getState().setMode(u === e ? null : e), O = V(a.Row, {
		key: "tools",
		gap: 4,
		wrap: !0
	}, V(a.Button, {
		size: "sm",
		disabled: D,
		title: ne(Q.auto),
		onClick: () => void S(!1)
	}, "Auto curve"), V(a.Button, {
		size: "sm",
		disabled: D,
		title: ne(Q.bright),
		onClick: () => void S(!0)
	}, "Bright scene"), V(a.Button, {
		size: "sm",
		active: u === "pick",
		disabled: !y,
		title: y ? Q.pick : Sr,
		onClick: () => re("pick")
	}, "Pick luminance"), V(a.Button, {
		size: "sm",
		active: u === "hover",
		disabled: !y,
		title: y ? Q.hover : Sr,
		onClick: () => re("hover")
	}, "Adjust on image"), V(a.Button, {
		size: "sm",
		active: l,
		title: Q.nodes,
		onClick: () => c.getState().setSlidersVisible(!l)
	}, "Node sliders")), k = () => {
		let e = G(g);
		if (!l || e.length === 0) return null;
		let n = d >= 0 ? d : f >= 0 ? f : zt(e.length), r = Math.min(n, e.length - 1), i = (n, i) => V("div", {
			key: n,
			title: pr[n]
		}, V(t.components.Slider, {
			label: `${i} (%)`,
			value: Er(e[r][n === "x" ? 0 : 1] * 100, .1),
			min: 0,
			max: 100,
			step: .1,
			defaultValue: 50,
			onChange: (e) => {
				s.setParams(q(W(Pt(G(b()), r, n, e / 100).nodes))), c.getState().setSelected(r);
			},
			onCommit: () => s.commit("Node position")
		}));
		return V(a.Stack, {
			key: "node-sliders",
			gap: 6
		}, i("x", "Node x position"), i("y", "Node y position"));
	}, A = () => V(a.Field, {
		key: "default-method",
		label: "Default method"
	}, V(a.Select, {
		ariaLabel: "Default method",
		title: dr,
		value: Ar(),
		options: ln.map((e) => ({
			value: e.value,
			label: e.label
		})),
		onChange: (e) => {
			t.settings.set(un, e), ee((e) => e + 1);
		}
	})), j = t.settings.get(wr, !1), ie = V(a.Section, {
		key: "gamut",
		title: Cr,
		right: V(a.Button, {
			variant: "ghost",
			size: "sm",
			title: fr,
			"aria-label": `${j ? "Hide" : "Show"} ${Cr.toLowerCase()}`,
			onClick: () => {
				t.settings.set(wr, !j), ee((e) => e + 1);
			}
		}, j ? "Hide" : "Show")
	}, j ? V(a.Stack, { gap: 6 }, ..._.gamut ? [
		C("gamut_strength"),
		C("purity_boost"),
		C("gamut_threshold_c"),
		C("gamut_threshold_m"),
		C("gamut_threshold_y"),
		C("gamut_limit_c"),
		C("gamut_limit_m"),
		C("gamut_limit_y"),
		w(ur, g.color_space)
	] : [], A()) : null), M = g.workflow_mode >= 1 ? lr : cr.tip;
	return V(a.Stack, { gap: 10 }, (e ?? 1) < 2 ? V("p", {
		key: "older",
		style: {
			margin: 0,
			color: a.tokens.textMuted,
			fontSize: 11
		}
	}, xr) : null, te(), V(vr, { camera: h }), O, k(), _.preserveColours ? w(ar, g.preserve_colors) : null, w(or, g.workflow_mode), w(sr, g.color_look), _.lookOpacity ? C("look_opacity") : null, _.highlightGain ? C("highlight_gain") : null, _.shadowLift ? C("shadow_lift") : null, _.contrast ? C("contrast_brilliance_power") : null, w(cr, g.exposure_fusion, M), _.fusionDetail ? C("exposure_stops") : null, _.fusionDetail ? C("exposure_bias") : null, _.saturation ? C("saturation_boost") : null, _.saturation ? C("ucs_saturation_balance") : null, _.highlightCorr ? C("highlight_corr") : null, _.rolloff ? C("use_rolloff") : null, ie, V("div", {
		key: "scale",
		title: mr
	}, V(t.components.Slider, {
		label: "Scale for graph",
		value: p,
		min: 0,
		max: 40,
		step: .01,
		defaultValue: 0,
		onChange: (e) => c.getState().setGraphScale(e)
	})));
}
//#endregion
//#region src/fusion/layout.ts
var $ = {
	idle: 0,
	g1: 1,
	w0: 2,
	w1: 3,
	build: 4,
	assemble: 5,
	final: 6
}, Vr = `precision highp int;
${ue}
${Re}
ivec2 bfFrame() { return ivec2(floor(1.0 / uTexel + 0.5)); }
ivec2 bfHalfSize(ivec2 s) { return (s - 1) / 2 + 1; }
int bfRows(int texels, int width) { return (texels + width - 1) / width; }
vec4 bfOneHot(int i) { return vec4(equal(ivec4(i), ivec4(0, 1, 2, 3))); }
// num_levels: rad = MIN(W, ceil(256 * pass / source)) by the long edges, then
// the allocation loop's stop rule, held at two levels or more.
int bfLevelCount(ivec2 frame) {
  float source = max(uSourceSize.x, uSourceSize.y);
  float longest = float(max(frame.x, frame.y));
  int rad = min(frame.x, 256);
  if (source > 0.0) rad = min(frame.x, int(min(ceil(256.0 * longest / source), 65536.0)));
  int levels = 8;
  ivec2 s = frame;
  int stride = 1;
  for (int k = 0; k < 8; k++) {
    s = bfHalfSize(s);
    stride *= 2;
    if (stride > rad || s.x < 4 || s.y < 4) {
      levels = k + 1;
      break;
    }
  }
  return max(levels, 2);
}
// Level k's size and S_k, the first row of its block: odd levels in one
// target and even in the other, each after the one two below it.
void bfLevel(ivec2 frame, int k, out ivec2 size, out int start) {
  ivec2 s = frame;
  int nextOdd = 1;
  int nextEven = 1;
  size = frame;
  start = 1;
  for (int m = 1; m <= 8; m++) {
    if (m > k) break;
    s = bfHalfSize(s);
    int rows = bfRows(3 * s.x * s.y, frame.x);
    if ((m & 1) == 1) {
      start = nextOdd;
      nextOdd += rows;
    } else {
      start = nextEven;
      nextEven += rows;
    }
    size = s;
  }
}
// The sentinel row and level 0's weights, four to a texel.
int bfW0Rows(ivec2 frame) { return 1 + bfRows((3 * frame.x * frame.y + 3) / 4, frame.x); }
// Every block within the frame: A_k at S_k, D_k at S_k+1.
bool bfFits(ivec2 frame, int levels) {
  int used = bfW0Rows(frame);
  for (int k = 1; k < 8; k++) {
    if (k >= levels) break;
    ivec2 size;
    int start;
    ivec2 next;
    int nextStart;
    bfLevel(frame, k, size, start);
    bfLevel(frame, k + 1, next, nextStart);
    used = max(used, max(start, nextStart) + bfRows(3 * size.x * size.y, frame.x));
  }
  return used <= frame.y;
}
// The step this draw runs, and its level; idle draws come first.
void bfSchedule(int levels, out int kind, out int level) {
  int t = uPassIndex - (19 - (2 * levels + 3));
  kind = ${$.idle};
  level = 0;
  if (t < 2) return;
  if (t == 2) {
    kind = ${$.g1};
    level = 1;
  } else if (t == 3) {
    kind = ${$.w0};
  } else if (t == 4) {
    kind = ${$.w1};
    level = 1;
  } else if (t <= levels + 2) {
    kind = ${$.build};
    level = t - 3;
  } else if (t <= 2 * levels + 1) {
    kind = ${$.assemble};
    level = 2 * levels + 2 - t;
  } else {
    kind = ${$.final};
  }
}
// The rows a draw writes: its block's, whole rows.
ivec4 bfRegion() {
  ivec2 frame = bfFrame();
  int levels = bfLevelCount(frame);
  int kind;
  int level;
  bfSchedule(levels, kind, level);
  if (kind == ${$.final}) return ivec4(0, 0, frame);
  if (kind == ${$.idle} || !bfFits(frame, levels)) return ivec4(0);
  if (kind == ${$.w0}) return ivec4(0, 0, frame.x, bfW0Rows(frame));
  ivec2 size;
  int start;
  bfLevel(frame, level, size, start);
  if (kind == ${$.assemble}) {
    ivec2 next;
    bfLevel(frame, level + 1, next, start);
  }
  return ivec4(0, start, frame.x, start + bfRows(3 * size.x * size.y, frame.x));
}
// lcHalf: the half float nearest v, ties away from zero, so the target
// stores what the model stores whatever rounding its own conversion uses.
float bfHalf(float v) {
  if (abs(v) < 6.103515625e-5) return floor(v * 16777216.0 + 0.5) * 5.9604644775390625e-8;
  return uintBitsToFloat((floatBitsToUint(v) + 0x1000u) & 0xFFFFE000u);
}
vec4 bfStore(vec4 v) {
  vec4 c = clamp(v, vec4(-65504.0), vec4(65504.0));
  return vec4(bfHalf(c.x), bfHalf(c.y), bfHalf(c.z), bfHalf(c.w));
}
// bcFusion: (exposure_fusion, preserve_colors, exposure_stops, exposure_bias)
// as derive committed them, the ints whole; held to the params' ranges again
// here, at no cost, so no value can index past what the atlas holds.
int bfExposures() { return clamp(int(bcFusion.x), 0, 2) + 1; }
float bfNorm() { return clamp(bcFusion.y, 0.0, 6.0); }
// exposure_increment
float bfMul(int e) {
  float stops = clamp(bcFusion.z, 0.01, 4.0);
  float bias = clamp(bcFusion.w, -1.0, 1.0);
  return exp2(stops * float(e) + stops * float(bfExposures() - 1) * (bias - 1.0) / 2.0);
}
// The input in the working space, as the transform takes it in.
vec3 bfWork(highp ivec2 q) { return ${N(g)} * bcSanitise(fetchInput(q)); }
vec3 bfExposed(highp ivec2 q, float mul, float norm) { return bcApplyCurve(bfWork(q), mul, norm); }
float bfTap(int i) { return i == 2 ? 0.375 : (i == 1 || i == 3 ? 0.25 : 0.0625); }
// gauss_blur's boundary: about pixel 0 on the left, past the edge on the
// right; clamped into levels under 3 px, where upstream reads past them.
int bfMirror(int i, int n) { return clamp(min(abs(i), 2 * n - 1 - i), 0, n - 1); }
// Slot e of a level's position, in a block starting at row start.
vec4 bfSlot(int start, int levelWidth, ivec2 at, int e, int width) {
  int n = 3 * (at.y * levelWidth + at.x) + e;
  int row = n / width;
  return fetchPrev4(ivec2(n - row * width, start + row));
}
float bfFastExp(float x) {
  float k = 1065353216.0 + x * 11401300.0;
  return intBitsToFloat(int(max(k, 0.0)));
}
// compute_features: saturation times well-exposedness.
float bfFeatures(vec3 c) {
  float mx = max(c.r, max(c.g, c.b));
  float mn = min(c.r, min(c.g, c.b));
  float sat = 0.1 + 0.1 * (mx - mn) / max(1.0e-4, mx);
  vec3 d = abs(c - vec3(0.54));
  float v = max(max(d.r, d.g), d.b);
  return sat * (0.2 + bfFastExp(-v * v / 0.25));
}
float bfContrast(vec3 detail) { return 0.1 + length(detail); }
// gauss_expand's weights from fine index i on coarse (i / 2) - 1 to (i / 2) + 1.
vec3 bfExpandWeights(int i, int n) {
  vec3 w = vec3(0.0);
  int b = i / 2;
  for (int t = 0; t < 5; t++) {
    int m = bfMirror(i + t - 2, n);
    if ((m & 1) == 0) w += 2.0 * bfTap(t) * vec3(equal(ivec3(m / 2 - b + 1), ivec3(0, 1, 2)));
  }
  return w;
}
// gauss_expand of slot e of the level above (a block at row start,
// coarseWidth wide) at a fine position of a level fineSize wide.
vec4 bfExpand(int start, int coarseWidth, ivec2 fine, ivec2 fineSize, int e, int width) {
  vec3 wx = bfExpandWeights(fine.x, fineSize.x);
  vec3 wy = bfExpandWeights(fine.y, fineSize.y);
  ivec2 b = fine / 2;
  vec4 sum = vec4(0.0);
  for (int oy = 0; oy < 3; oy++) {
    for (int ox = 0; ox < 3; ox++) {
      float w = dot(wy, bfOneHot(oy).xyz) * dot(wx, bfOneHot(ox).xyz);
      if (w > 0.0) sum += w * bfSlot(start, coarseWidth, b + ivec2(ox - 1, oy - 1), e, width);
    }
  }
  return sum;
}
// G_1,e: gauss_reduce of exposure e, curved, from the input.
vec3 bfReduceInput(ivec2 frame, ivec2 at, int e) {
  float mul = bfMul(e);
  float norm = bfNorm();
  vec3 sum = vec3(0.0);
  for (int j = 0; j < 5; j++) {
    int y = bfMirror(2 * at.y + j - 2, frame.y);
    vec3 row = vec3(0.0);
    for (int i = 0; i < 5; i++) {
      row += bfTap(i) * bfExposed(ivec2(bfMirror(2 * at.x + i - 2, frame.x), y), mul, norm);
    }
    sum += bfTap(j) * row;
  }
  return sum;
}
vec4 bfG1(ivec2 frame, ivec2 at, int e) {
  if (e >= bfExposures()) return vec4(0.0);
  return bfStore(vec4(bfReduceInput(frame, at, e), 0.0));
}
// Level 0's weights, four (pixel, slot) values a texel, behind the sentinel.
vec4 bfW0(ivec2 frame, ivec2 q) {
  if (q.y == 0) return vec4(1.5);
  int exposures = bfExposures();
  float norm = bfNorm();
  ivec2 size1;
  int start1;
  bfLevel(frame, 1, size1, start1);
  int t = (q.y - 1) * frame.x + q.x;
  int total = 3 * frame.x * frame.y;
  vec4 r = vec4(0.0);
  for (int s = 0; s < 4; s++) {
    int n = 4 * t + s;
    int pix = n / 3;
    int e = n - 3 * pix;
    if (n < total && e < exposures) {
      ivec2 p = ivec2(pix - (pix / frame.x) * frame.x, pix / frame.x);
      vec3 c0 = bfExposed(p, bfMul(e), norm);
      r += bfFeatures(c0) * bfContrast(c0 - bfExpand(start1, size1.x, p, frame, e, frame.x).rgb) * bfOneHot(s);
    }
  }
  return bfStore(r);
}
// A1: G_1,e again from the input (G1's own block is two draws back), and
// w_1,e reduced from level 0's weights.
vec4 bfW1(ivec2 frame, ivec2 at, int e) {
  if (e >= bfExposures()) return vec4(0.0);
  vec3 g = bfReduceInput(frame, at, e);
  float w = 0.0;
  for (int j = 0; j < 5; j++) {
    int y = bfMirror(2 * at.y + j - 2, frame.y);
    float row = 0.0;
    for (int i = 0; i < 5; i++) {
      int n = 3 * (y * frame.x + bfMirror(2 * at.x + i - 2, frame.x)) + e;
      int t = n / 4;
      int texelRow = t / frame.x;
      row += bfTap(i) * dot(fetchPrev4(ivec2(t - texelRow * frame.x, 1 + texelRow)), bfOneHot(n - 4 * t));
    }
    w += bfTap(j) * row;
  }
  return bfStore(vec4(g, w));
}
// A_k: gauss_reduce of slot e of level k - 1, colour and weight.
vec4 bfBuild(ivec2 frame, int k, ivec2 at, int e) {
  if (e >= bfExposures()) return vec4(0.0);
  ivec2 size;
  int start;
  bfLevel(frame, k - 1, size, start);
  vec4 sum = vec4(0.0);
  for (int j = 0; j < 5; j++) {
    int y = bfMirror(2 * at.y + j - 2, size.y);
    vec4 row = vec4(0.0);
    for (int i = 0; i < 5; i++) {
      row += bfTap(i) * bfSlot(start, size.x, ivec2(bfMirror(2 * at.x + i - 2, size.x), y), e, frame.x);
    }
    sum += bfTap(j) * row;
  }
  return bfStore(sum);
}
// out_k = sum w (G - expand(D_k+1)) / sum w over the exposures; stores
// (G_e - out, 0), or at level 1 (G_e, out[e]).
vec4 bfAssemble(ivec2 frame, int levels, int k, ivec2 at, int e) {
  int exposures = bfExposures();
  ivec2 size;
  int start;
  bfLevel(frame, k, size, start);
  ivec2 coarse;
  int unused;
  bfLevel(frame, k + 1, coarse, unused);
  ivec2 skipped;
  int above;
  bfLevel(frame, k + 2, skipped, above);
  bool top = k == levels - 1;
  vec3 comb = vec3(0.0);
  float weight = 0.0;
  vec3 own = vec3(0.0);
  for (int s = 0; s < 3; s++) {
    if (s < exposures) {
      vec4 a = bfSlot(start, size.x, at, s, frame.x);
      vec3 lap = a.rgb;
      if (!top) lap -= bfExpand(above, coarse.x, at, size, s, frame.x).rgb;
      comb += a.w * lap;
      weight += a.w;
      if (s == e) own = a.rgb;
    }
  }
  vec3 blended = weight > 1.0e-8 ? comb / weight : comb;
  return bfStore(k == 1 ? vec4(own, dot(blended, bfOneHot(e).xyz)) : vec4(own - blended, 0.0));
}
// out_0, max 0: level 0's Laplacians c0 - expand(G1) blended with their
// weights, plus expand(out1); or the unfused curve without float targets.
vec4 bfFinal(ivec2 frame, int levels, ivec2 q) {
  vec3 work = bfWork(q);
  float norm = bfNorm();
  if (!(fetchPrev4(ivec2(0)).x > 1.25 && bfFits(frame, levels))) return vec4(bfStore(vec4(bcApplyCurve(work, 1.0, norm), 1.0)).rgb, 1.0);
  int exposures = bfExposures();
  ivec2 size1;
  int start1;
  bfLevel(frame, 1, size1, start1);
  ivec2 size2;
  int start2;
  bfLevel(frame, 2, size2, start2);
  vec3 comb = vec3(0.0);
  float weight = 0.0;
  vec3 out1 = vec3(0.0);
  for (int s = 0; s < 3; s++) {
    vec4 x = bfExpand(start2, size1.x, q, frame, s, frame.x);
    out1 += x.w * bfOneHot(s).xyz;
    if (s < exposures) {
      vec3 c0 = bcApplyCurve(work, bfMul(s), norm);
      vec3 lap = c0 - x.rgb;
      float w = bfFeatures(c0) * bfContrast(lap);
      comb += w * lap;
      weight += w;
    }
  }
  vec3 blended = weight > 1.0e-8 ? comb / weight : comb;
  return vec4(bfStore(vec4(max(blended + out1, vec3(0.0)), 1.0)).rgb, 1.0);
}
`, Hr = {
	g1: "c = bfG1(frame, at, e);",
	w0: "c = bfW0(frame, q);",
	w1: "c = bfW1(frame, at, e);",
	build: "c = bfBuild(frame, level, at, e);",
	assemble: "c = bfAssemble(frame, levels, level, at, e);",
	final: "c = bfFinal(frame, levels, q);"
}, Ur = `
ivec2 frame = bfFrame();
ivec2 q = ivec2(gl_FragCoord.xy);
int levels = bfLevelCount(frame);
int kind;
int level;
bfSchedule(levels, kind, level);
if (kind == ${$.final}) {
  ${Hr.final}
} else if (kind != ${$.idle} && bfFits(frame, levels)) {
  if (kind == ${$.w0}) {
    ${Hr.w0}
  } else {
    ivec2 size;
    int start;
    bfLevel(frame, level, size, start);
    if (kind == ${$.assemble}) {
      ivec2 next;
      bfLevel(frame, level + 1, next, start);
    }
    int rel = (q.y - start) * frame.x + q.x;
    if (rel >= 0 && rel < 3 * size.x * size.y) {
      int p = rel / 3;
      int e = rel - 3 * p;
      ivec2 at = ivec2(p - (p / size.x) * size.x, p / size.x);
      if (kind == ${$.g1}) {
        ${Hr.g1}
      } else if (kind == ${$.w1}) {
        ${Hr.w1}
      } else if (kind == ${$.build}) {
        ${Hr.build}
      } else {
        ${Hr.assemble}
      }
    }
  }
}
`, Wr = "return bfRegion();", Gr = () => ({
	key: "bcFusion",
	glslType: "vec4",
	default: at.bcFusion
});
function Kr() {
	return [Gr(), ...lt()];
}
function qr() {
	return {
		prepass: {
			passes: [{
				glsl: Ur,
				helpers: Vr,
				region: Wr,
				channels: 4,
				iterations: 19,
				uniforms: Kr()
			}],
			dormantWhen: { bcFusion: [
				0,
				0,
				0,
				0
			] }
		},
		fused: "bcSanitise(slTransformPass)"
	};
}
//#endregion
//#region src/index.ts
var Jr = "base-curve.panel", Yr = "base-curve.overlay", Xr = null;
function Zr(e) {
	dt(e), e.registerPipeline(ct(qr())), Tn(), e.registerPanel({
		id: Jr,
		title: yr,
		component: Pr,
		defaultDock: {
			module: "develop",
			direction: "right",
			order: 4,
			width: 268
		},
		modules: ["develop"],
		onReset: Mr
	}), e.registerSlot({
		id: Yr,
		slot: "develop-canvas-overlay",
		component: Xn,
		order: 56
	}), Xr?.(), Xr = Jn();
}
function Qr() {
	En() && J().getState().setMode(null), Xr?.(), Xr = null, Fn();
}
//#endregion
export { Zr as activate, Qr as deactivate };

//# sourceMappingURL=index.js.map