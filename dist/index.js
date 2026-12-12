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
], o = (e, t) => [
	1 - t + t * e[0],
	t * e[1],
	t * e[2],
	t * e[3],
	1 - t + t * e[4],
	t * e[5],
	t * e[6],
	t * e[7],
	1 - t + t * e[8]
], s = (e, t, n) => [
	e[0],
	t[0],
	n[0],
	e[1],
	t[1],
	n[1],
	e[2],
	t[2],
	n[2]
], c = (e) => [
	e[0],
	e[3],
	e[6],
	e[1],
	e[4],
	e[7],
	e[2],
	e[5],
	e[8]
], l = {
	x: .31271,
	y: .32902
}, u = [
	.9642,
	1,
	.8249
], d = [
	.8951,
	.2664,
	-.1614,
	-.7502,
	1.7135,
	.0367,
	.0389,
	-.0685,
	1.0296
], f = (e) => [
	e.x / e.y,
	1,
	(1 - e.x - e.y) / e.y
];
function p(e, r) {
	let o = s(f(e[0]), f(e[1]), f(e[2]));
	return t(o, a(n(i(o), r)));
}
function m(e, r) {
	let o = n(d, e), s = n(d, r);
	return t(t(i(d), a([
		s[0] / o[0],
		s[1] / o[1],
		s[2] / o[2]
	])), d);
}
var h = (e) => {
	let n = f(l);
	return t(m(n, u), p(e, n));
}, ee = h([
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
]), te = h([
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
]), g = t(i(ee), te), _ = i(g), v = {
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
		label: t.label,
		...t.display ? { display: t.display } : {}
	});
}
var ne = (e, t) => {
	let n = Math.min(e.max, Math.max(e.min, t));
	return e.type === "int" ? Math.round(n) : n;
};
function b(e, t) {
	let n = {};
	for (let [r, i] of Object.entries(e)) {
		let e = t[r];
		n[r] = i.type === "bool" ? typeof e == "boolean" ? e : i.default : ne(i, typeof e == "number" && Number.isFinite(e) ? e : i.default);
	}
	return n;
}
function re(e) {
	return b(e, {});
}
function x(e, t) {
	let n = [];
	for (let r in e) n.push({
		key: r,
		glslType: e[r],
		default: t[r]
	});
	return n;
}
function S(e, t) {
	let n = { ...t };
	for (let [r, i] of Object.entries(t)) {
		let t = e[r];
		t && t.type !== "bool" && typeof i == "number" && (Number.isNaN(i) ? delete n[r] : n[r] = ne(t, i));
	}
	return n;
}
var ie = (e, t) => Object.fromEntries(Object.entries(t).map(([t, n]) => [`${e}.${t}`, n]));
function ae(e, t) {
	let n = `${e}.`, r = {};
	for (let [e, i] of Object.entries(t)) e.startsWith(n) && (typeof i == "number" || typeof i == "boolean") && (r[e.slice(n.length)] = i);
	return r;
}
var C = (e, t) => `n${e}${t}`, oe = [
	[0, 0],
	[.5, .5],
	[1, 1]
], w = {
	scale: 100,
	unit: "%",
	decimals: 1
};
function se() {
	let e = {};
	for (let t = 0; t < 20; t++) {
		let n = oe[t] ?? [0, 0];
		e[C(t, "x")] = {
			type: "float",
			default: n[0],
			min: 0,
			max: 1,
			label: `Node ${t + 1} x`,
			display: w
		}, e[C(t, "y")] = {
			type: "float",
			default: n[1],
			min: 0,
			max: 1,
			label: `Node ${t + 1} y`,
			display: w
		};
	}
	return e;
}
var ce = se(), le = [
	"display",
	"kinematic",
	"dynamic",
	"cinematic DRT"
], ue = [
	"none",
	"luminance",
	"max RGB",
	"average RGB",
	"sum RGB",
	"norm RGB",
	"basic power"
], T = [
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
], de = [
	"sRGB (Rec.709)",
	"Adobe RGB",
	"Rec.2020"
], E = [
	"none",
	"two exposures",
	"three exposures"
], D = (e) => e.charAt(0).toUpperCase() + e.slice(1), fe = (e) => D(e === "natural look" ? "natural" : e), pe = (e) => ({ options: e.map(D) }), O = (e, t = 0, n = 0) => ({
	scale: e,
	offset: t,
	unit: "%",
	decimals: n
}), k = {
	node_count: {
		type: "int",
		default: oe.length,
		min: 0,
		max: 20,
		label: "Nodes"
	},
	curve_type: {
		type: "int",
		default: 0,
		min: 0,
		max: 2,
		label: "Curve type"
	},
	...ce,
	exposure_fusion: {
		type: "int",
		default: 0,
		min: 0,
		max: 2,
		label: "Fusion",
		display: pe(E)
	},
	exposure_stops: {
		type: "float",
		default: 1,
		min: .01,
		max: 4,
		label: "Shift",
		display: { decimals: 2 }
	},
	exposure_bias: {
		type: "float",
		default: 1,
		min: -1,
		max: 1,
		label: "Bias",
		display: { decimals: 2 }
	},
	preserve_colors: {
		type: "int",
		default: 0,
		min: 0,
		max: 6,
		label: "Preserve colours",
		display: pe(ue)
	},
	workflow_mode: {
		type: "int",
		default: 3,
		min: 0,
		max: 3,
		label: "Workflow mode",
		display: pe(le)
	},
	shadow_lift: {
		type: "float",
		default: 0,
		min: 0,
		max: 2,
		label: "Shadows",
		display: O(100, -100)
	},
	highlight_gain: {
		type: "float",
		default: 1,
		min: 0,
		max: 2,
		label: "Highlights",
		display: O(100, -100)
	},
	ucs_saturation_balance: {
		type: "float",
		default: .2,
		min: -.75,
		max: .75,
		label: "Balance",
		display: O(100)
	},
	saturation_boost: {
		type: "float",
		default: 0,
		min: -1,
		max: 1,
		label: "Saturation",
		display: O(100)
	},
	gamut_strength: {
		type: "float",
		default: 0,
		min: 0,
		max: 1,
		label: "Smoothness",
		display: O(100, 0, 1)
	},
	highlight_corr: {
		type: "float",
		default: 0,
		min: -1,
		max: 1,
		label: "Hue/sat",
		display: O(100)
	},
	color_space: {
		type: "int",
		default: 2,
		min: 0,
		max: 2,
		label: "Colour space",
		display: { options: [...de] }
	},
	color_look: {
		type: "int",
		default: 0,
		min: 0,
		max: 10,
		label: "Colour look",
		display: { options: T.map(fe) }
	},
	look_opacity: {
		type: "float",
		default: 1,
		min: 0,
		max: 1,
		label: "Look opacity",
		display: O(100)
	},
	use_rolloff: {
		type: "float",
		default: 0,
		min: 0,
		max: 1,
		label: "Roll-off",
		display: O(100)
	},
	contrast_brilliance_power: {
		type: "float",
		default: 1,
		min: .75,
		max: 1.25,
		label: "Contrast",
		display: O(400, -400)
	},
	purity_boost: {
		type: "float",
		default: 0,
		min: -.5,
		max: 1,
		label: "Purity",
		display: O(100, 0, 1)
	},
	gamut_threshold_c: {
		type: "float",
		default: .15,
		min: 0,
		max: 1,
		label: "Threshold C",
		display: O(100, 0, 1)
	},
	gamut_threshold_m: {
		type: "float",
		default: .15,
		min: 0,
		max: 1,
		label: "Threshold M",
		display: O(100, 0, 1)
	},
	gamut_threshold_y: {
		type: "float",
		default: .15,
		min: 0,
		max: 1,
		label: "Threshold Y",
		display: O(100, 0, 1)
	},
	gamut_limit_c: {
		type: "float",
		default: .2,
		min: 0,
		max: 1,
		label: "Limit C",
		display: O(100, 0, 1)
	},
	gamut_limit_m: {
		type: "float",
		default: .3,
		min: 0,
		max: 1,
		label: "Limit M",
		display: O(100, 0, 1)
	},
	gamut_limit_y: {
		type: "float",
		default: .2,
		min: 0,
		max: 1,
		label: "Limit Y",
		display: O(100, 0, 1)
	}
}, me = re(k);
function he(e) {
	let t = [];
	for (let n = 0; n < e.node_count; n++) t.push([e[C(n, "x")], e[C(n, "y")]]);
	return t;
}
//#endregion
//#region src/glsl/common.ts
function ge(e) {
	let t = e.toPrecision(10);
	return /[.e]/.test(t) ? t : `${t}.0`;
}
var _e = (e) => `vec3(${e.map(ge).join(", ")})`, A = (e) => `mat3(${c(e).map(ge).join(", ")})`, ve = "vec3 bcEncode(vec3 x) {\n  vec3 a = abs(x);\n  vec3 e = mix(a * 12.92, 1.055 * pow(a, vec3(1.0 / 2.4)) - 0.055, greaterThanEqual(a, vec3(0.0031308)));\n  return sign(x) * e;\n}", ye = "vec3 bcSanitise(vec3 c) {\n  return vec3(\n    isnan(c.r) ? 0.0 : clamp(c.r, -1.0e6, 1.0e6),\n    isnan(c.g) ? 0.0 : clamp(c.g, -1.0e6, 1.0e6),\n    isnan(c.b) ? 0.0 : clamp(c.b, -1.0e6, 1.0e6));\n}", j = Math.fround, be = j(2350988701644575e-53), xe = 20;
function Se(e, t, n) {
	if (e <= 0 || e > xe) return null;
	for (let n = 0; n < e; n++) if (t[1 + n * 3] === 0) return null;
	let r = n.slice(0, e);
	for (let n = 1; n < e; n++) {
		let e = j(t[2 + (n - 1) * 3] / t[1 + (n - 1) * 3]);
		t[1 + n * 3] = j(t[1 + n * 3] - j(e * t[0 + n * 3])), r[n] = j(r[n] - j(e * r[n - 1]));
	}
	r[e - 1] = j(r[e - 1] / t[1 + (e - 1) * 3]);
	for (let n = e - 2; n >= 0; n--) r[n] = j(j(r[n] - j(t[0 + (n + 1) * 3] * r[n + 1])) / t[1 + n * 3]);
	return r;
}
var Ce = (e) => {
	for (let t = 0; t < e.length - 1; t++) if (e[t + 1] <= e[t]) return !1;
	return !0;
};
function we(e, t) {
	let n = e.length;
	if (n <= 1 || !Ce(e)) return null;
	let r = Array(3 * n).fill(0), i = Array(n).fill(0);
	r[1] = 1, r[3] = 0;
	for (let a = 1; a < n - 1; a++) i[a] = j(j(j(t[a + 1] - t[a]) / j(e[a + 1] - e[a])) - j(j(t[a] - t[a - 1]) / j(e[a] - e[a - 1]))), r[2 + (a - 1) * 3] = j(j(e[a] - e[a - 1]) / 6), r[1 + a * 3] = j(j(e[a + 1] - e[a - 1]) / 3), r[0 + (a + 1) * 3] = j(j(e[a + 1] - e[a]) / 6);
	return r[2 + (n - 2) * 3] = 0, r[1 + (n - 1) * 3] = 1, Se(n, r, i);
}
function Te(e, t) {
	let n = e.length;
	if (n <= 1 || !Ce(e)) return null;
	let r = Array(n).fill(0), i = Array(n + 1).fill(0);
	for (let i = 0; i < n - 1; i++) r[i] = j(j(t[i + 1] - t[i]) / j(e[i + 1] - e[i]));
	r[n - 1] = r[n - 2], i[0] = r[0], i[n - 1] = r[n - 1];
	for (let e = 1; e < n - 1; e++) i[e] = j(j(r[e - 1] + r[e]) * .5);
	for (let e = 0; e < n; e++) if (Math.abs(r[e]) < be) i[e] = 0, i[e + 1] = 0;
	else {
		let t = j(i[e] / r[e]), n = j(i[e + 1] / r[e]), a = j(j(t * t) + j(n * n));
		if (a > 9) {
			let o = j(Math.sqrt(a));
			i[e] = j(j(j(3 * t) * r[e]) / o), i[e + 1] = j(j(j(3 * n) * r[e]) / o);
		}
	}
	return i;
}
function Ee(e, t) {
	let n = e.length;
	if (n <= 1 || !Ce(e)) return null;
	let r = Array(n).fill(0);
	r[0] = j(j(t[1] - t[0]) / j(e[1] - e[0]));
	for (let i = 1; i < n - 1; i++) r[i] = j(j(t[i + 1] - t[i - 1]) / j(e[i + 1] - e[i - 1]));
	return r[n - 1] = j(j(t[n - 1] - t[n - 2]) / j(e[n - 1] - e[n - 2])), r;
}
function De(e, t, n) {
	return n === 0 ? we(e, t) : n === 1 ? Ee(e, t) : Te(e, t);
}
function Oe(e, t) {
	let n = e.length;
	for (let r = 0; r < n - 1; r++) if (t < e[r + 1]) return r;
	return n - 2;
}
function ke(e, t, n, r) {
	let i = Oe(e, t), a = j(t - e[i]), o = j(e[i + 1] - e[i]);
	return j(n[i] + a * (j(j(n[i + 1] - n[i]) / o) - (r[i + 1] / 6 + r[i] / 3) * o + a * (.5 * r[i] + a * (j(r[i + 1] - r[i]) / (6 * o)))));
}
function Ae(e, t, n, r) {
	let i = Oe(e, t), a = r[i], o = r[i + 1], s = j(e[i + 1] - e[i]), c = j(j(t - e[i]) / s), l = j(c * c), u = j(c * l), d = j(2 * u - 3 * l + 1), f = j(1 * u - 2 * l + c), p = j(-2 * u + 3 * l), m = j(1 * u - 1 * l);
	return j(j(j(j(d * n[i]) + j(j(f * s) * a)) + j(p * n[i + 1])) + j(j(m * s) * o));
}
function je(e, t, n, r, i) {
	return i === 0 ? ke(e, t, n, r) : Ae(e, t, n, r);
}
//#endregion
//#region src/curve/lut.ts
var M = Math.fround, Me = 65536, N = 65535, Ne = M(1 / N);
function P(e) {
	return Number.isFinite(e) && Math.abs(e) < 2147483648 ? Math.trunc(e) : -2147483648;
}
var Pe = (e) => e > N ? N : e < 0 ? 0 : e;
function Fe(e, t) {
	if (t < e.firstPointX) return e.firstPointY;
	if (t > e.lastPointX) return e.lastPointY;
	let n = P(M(je(e.x, M(t * Ne), e.y, e.coeffs, e.type) * N) + .5);
	return n > N ? N : n < 0 ? 0 : n;
}
var Ie = (e, t) => Fe(e, t) / Me;
function Le(e, t) {
	let n = e[3], r = t[3], i = 0, a = 0;
	for (let o = 0; o < 3; o++) {
		let s = M(t[o] / r), c = M(e[o] / n);
		if (s > 0 && c > 0) {
			let s = M(M(Math.log(M(t[o] / r))) / M(Math.log(M(e[o] / n))));
			i = M(i + s), a++;
		}
	}
	return i = a ? M(i * M(1 / a)) : 1, [
		M(1 / n),
		r,
		i
	];
}
function Re(e, t) {
	return M(e[1] * M(M(t * e[0]) ** +e[2]));
}
var ze = [
	M(.7),
	M(.8),
	M(.9),
	1
];
function F(e, t) {
	let n = [], r = [];
	for (let [t, i] of e) {
		let e = M(t);
		(n.length === 0 || e > n[n.length - 1]) && (n.push(e), r.push(M(i)));
	}
	let i = n.length >= 2 ? De(n, r, t) : null;
	if (!i) return F([[0, 0], [1, 1]], t);
	let a = n.length, o = {
		type: t,
		x: n,
		y: r,
		coeffs: i,
		firstPointX: P(M(n[0] * N)),
		lastPointX: P(M(n[a - 1] * N)),
		firstPointY: P(M(r[0] * N)),
		lastPointY: P(M(r[a - 1] * N))
	}, s = n[a - 1], c = ze.map((e) => M(e * s)), l = c.map((e) => Ie(o, Pe(P(M(e * Me)))));
	return {
		...o,
		unbounded: Le(c, l)
	};
}
function Be(e, t, n) {
	return t < 1 ? (Fe(e, Pe(Pe(P(M(t * Me))) + (n?.index ?? 0))) + (n?.value ?? 0)) / Me : Re(e.unbounded, t);
}
//#endregion
//#region src/curve/glsl.ts
var Ve = (e, t) => `${e}${Math.floor(t / 4)}.${"xyzw"[t % 4]}`, I = (e) => Ve("bcCurveX", e), He = (e) => Ve("bcCurveY", e), Ue = (e) => Ve("bcCurveC", e);
function We() {
	let e = [];
	for (let t = 1; t < 19; t++) e.push(`  if (${I(t + 1)} < 1.0e29) {
    bvec3 m = greaterThanEqual(t, vec3(${I(t)}));
    xa = mix(xa, vec3(${I(t)}), m);
    xb = mix(xb, vec3(${I(t + 1)}), m);
    ya = mix(ya, vec3(${He(t)}), m);
    yb = mix(yb, vec3(${He(t + 1)}), m);
    ca = mix(ca, vec3(${Ue(t)}), m);
    cb = mix(cb, vec3(${Ue(t + 1)}), m);
  }`);
	return e.join("\n");
}
var Ge = _e([
	v.matrixIn[3],
	v.matrixIn[4],
	v.matrixIn[5]
]), Ke = `vec3 bcCurveSample(vec3 xi) {
  vec3 t = xi * ${ge(Ne)};
  vec3 xa = vec3(${I(0)});
  vec3 xb = vec3(${I(1)});
  vec3 ya = vec3(${He(0)});
  vec3 yb = vec3(${He(1)});
  vec3 ca = vec3(${Ue(0)});
  vec3 cb = vec3(${Ue(1)});
${We()}
  vec3 h = xb - xa;
  vec3 v;
  if (bcCurveExp.w < 0.5) {
    vec3 dt = t - xa;
    v = ya + dt * ((yb - ya) / h - (cb / 6.0 + ca / 3.0) * h + dt * (0.5 * ca + dt * ((cb - ca) / (6.0 * h))));
  } else {
    vec3 dx = (t - xa) / h;
    vec3 dx2 = dx * dx;
    vec3 dx3 = dx * dx2;
    v = (2.0 * dx3 - 3.0 * dx2 + 1.0) * ya + (dx3 - 2.0 * dx2 + dx) * h * ca + (-2.0 * dx3 + 3.0 * dx2) * yb + (dx3 - dx2) * h * cb;
  }
  vec3 s = v * 65535.0 + 0.5;
  s = mix(vec3(0.0), s, lessThan(s, vec3(2147483648.0)));
  vec3 r = clamp(floor(s), 0.0, 65535.0) / 65536.0;
  r = mix(r, vec3(bcCurveEnds.w), greaterThan(xi, vec3(bcCurveEnds.y)));
  return mix(r, vec3(bcCurveEnds.z), lessThan(xi, vec3(bcCurveEnds.x)));
}
vec3 bcCurve(vec3 v) {
  vec3 above = bcCurveExp.y * pow(v * bcCurveExp.x, vec3(bcCurveExp.z));
  return mix(above, bcCurveSample(clamp(floor(v * 65536.0), 0.0, 65535.0)), lessThan(v, vec3(1.0)));
}
float bcNorm(vec3 c, float norm) {
  if (norm > 0.5 && norm < 1.5) return dot(${Ge}, c);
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
  bool perChannel = norm < 0.5;
  float lum = mul * bcNorm(c, norm);
  vec3 curved = bcCurve(perChannel ? c * mul : vec3(lum));
  if (perChannel) return max(curved, vec3(0.0));
  float ratio = 1.0;
  if (lum > 0.0) ratio = mul * curved.x / lum;
  return max(ratio * c, vec3(0.0));
}`, qe = "vec3 bcXyzToJzazbz(vec3 xyz) {\n  vec3 p = vec3(1.15 * xyz.x - 0.15 * xyz.z, 0.66 * xyz.y + 0.34 * xyz.x, xyz.z);\n  vec3 lms = mat3(0.41478972, -0.20151, -0.0166008, 0.579999, 1.120649, 0.2648, 0.014648, 0.0531008, 0.6684799) * p;\n  vec3 e = pow(max(lms / 10000.0, vec3(0.0)), vec3(0.159301758));\n  lms = pow((0.8359375 + 18.8515625 * e) / (1.0 + 18.6875 * e), vec3(134.034375));\n  vec3 iab = mat3(0.5, 3.524, 0.199076, 0.5, -4.066708, 1.096799, 0.0, 0.542708, -1.295875) * lms;\n  return vec3(max(0.44 * iab.x / (1.0 - 0.56 * iab.x) - 1.6295499532821566e-11, 0.0), iab.y, iab.z);\n}\nvec3 bcJzazbzToXyz(vec3 jab) {\n  float shifted = jab.x + 1.6295499532821566e-11;\n  float iz = max(shifted / (0.44 + 0.56 * shifted), 0.0);\n  vec3 lms = mat3(1.0, 1.0, 1.0, 0.1386050432715393, -0.1386050432715393, -0.096019242026319, 0.0580473161561189, -0.0580473161561189, -0.811891896056039) * vec3(iz, jab.y, jab.z);\n  vec3 e = pow(max(lms, vec3(0.0)), vec3(1.0 / 134.034375));\n  lms = 10000.0 * pow(max((0.8359375 - e) / (18.6875 * e - 18.8515625), vec3(0.0)), vec3(1.0 / 0.159301758));\n  vec3 p = mat3(1.9242264357876067, 0.3503167620949991, -0.0909828109828475, -1.0047923125953657, 0.7264811939316552, -0.3127282905230739, 0.037651404030618, -0.065384422948085, 1.5227665613052603) * lms;\n  float x = (p.x + 0.15 * p.z) / 1.15;\n  return vec3(x, (p.y - 0.34 * x) / 0.66, p.z);\n}", Je = "float bcCbrt(float v) {\n  return v > 0.0 ? pow(v, 1.0 / 3.0) : 0.0;\n}\nvec3 bcRgbToOklab(vec3 c) {\n  vec3 lms = mat3(0.4122214708, 0.2119034982, 0.0883024619, 0.5363325363, 0.6806995451, 0.2817188376, 0.0514459929, 0.1073969566, 0.6299787005) * c;\n  vec3 r = vec3(bcCbrt(lms.x), bcCbrt(lms.y), bcCbrt(lms.z));\n  return mat3(0.2104542553, 1.9779984951, 0.0259040371, 0.793617785, -2.428592205, 0.7827717662, -0.0040720403, 0.4505937099, -0.808675766) * r;\n}\nvec3 bcOklabToRgb(vec3 lab) {\n  vec3 r = mat3(1.0, 1.0, 1.0, 0.3963377774, -0.1055613458, -0.0894841775, 0.2158037573, -0.0638541728, -1.291485548) * lab;\n  return mat3(4.0767416621, -1.2684380046, -0.0041960863, -3.3077115913, 2.6097574011, -0.7034186147, 0.2309699292, -0.3413193965, 1.707614701) * (r * r * r);\n}\nfloat bcAcesNarkowicz(float x) {\n  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);\n}\nfloat bcAcesHill(float x) {\n  return clamp((x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081), 0.0, 1.0);\n}", Ye = [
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
function Xe(e) {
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
		curve: F(he(e), e.curve_type)
	};
}
function Ze(e) {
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
function Qe(e) {
	return e.color_look > 0 || e.workflow_mode > 0 || e.shadow_lift !== 1 || e.highlight_gain !== 1 || e.ucs_saturation_balance !== 0 || e.gamut_strength > 0 || e.purity_boost !== 0 || e.highlight_corr !== 0;
}
var $e = 5, et = (e) => Array.from({ length: $e }, (t, n) => `${e}${n}`), tt = [
	...et("bcCurveX"),
	...et("bcCurveY"),
	...et("bcCurveC"),
	"bcCurveEnds",
	"bcCurveExp"
], nt = {
	...Object.fromEntries(tt.map((e) => [e, "vec4"])),
	bcFlags: "vec4",
	bcTone: "vec4",
	bcSat: "vec4",
	bcGamutTh: "vec4",
	bcGamutS: "vec4",
	bcLuma: "vec4",
	bcLook: "mat3",
	bcFusion: "vec4"
}, rt = 1e30, it = 1e30, at = (e, t) => Array.from({ length: 20 }, (n, r) => e[r] ?? t), L = (e, t) => e.slice(t * 4, t * 4 + 4);
function ot(t) {
	let { data: n, curve: r } = t, i = at(r.x, rt), a = at(r.y, 0), s = at(r.coeffs.slice(0, r.x.length), 0), l = Math.min(it, Math.max(-1e30, r.unbounded[2])), u = (e, t) => (1 - (1 - e)) / Math.sqrt(Math.max(1.001, 1 + t) - 1), d = n.color_look > 0 ? Ye[n.color_look] : e, f = n.look_opacity, p = o(d, f);
	return {
		bcCurveX0: L(i, 0),
		bcCurveX1: L(i, 1),
		bcCurveX2: L(i, 2),
		bcCurveX3: L(i, 3),
		bcCurveX4: L(i, 4),
		bcCurveY0: L(a, 0),
		bcCurveY1: L(a, 1),
		bcCurveY2: L(a, 2),
		bcCurveY3: L(a, 3),
		bcCurveY4: L(a, 4),
		bcCurveC0: L(s, 0),
		bcCurveC1: L(s, 1),
		bcCurveC2: L(s, 2),
		bcCurveC3: L(s, 3),
		bcCurveC4: L(s, 4),
		bcCurveEnds: [
			r.firstPointX,
			r.lastPointX,
			r.firstPointY / 65536,
			r.lastPointY / 65536
		],
		bcCurveExp: [
			r.unbounded[0],
			r.unbounded[1],
			l,
			r.type
		],
		bcFlags: [
			n.workflow_mode,
			n.preserve_colors,
			+!!Qe(n),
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
			u(n.gamut_threshold_c, n.gamut_limit_c),
			u(n.gamut_threshold_m, n.gamut_limit_m),
			u(n.gamut_threshold_y, n.gamut_limit_y),
			+(n.color_look > 0)
		],
		bcLuma: [...Ze(n.color_space), 0],
		bcLook: c(n.color_look > 0 ? p : e),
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
var st = (e) => ot(Xe(e)), ct = A(v.matrixIn), lt = A(v.matrixOut), ut = ge(2 ** .25), dt = `${qe}
${Je}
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
  vec3 xyz = max(${ct} * c, vec3(0.0));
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
  vec3 o = ${lt} * (bcJzazbzToXyz(jab) / 400.0);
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
  vec3 xyz = ${ct} * c;
  float yIn = xyz.y;
  float yOut = yIn;
  if (mode > 0.5 && mode < 2.5) {
    vec3 jab = bcXyzToJzazbz(max(xyz, vec3(0.0)) * 400.0);
    float lj = clamp(jab.x, 0.0, 1.0);
    float kScale = 1.0 + 0.6 * lj * lj;
    float xScaled = yIn / kScale;
    yOut = (mode < 1.5 ? bcAcesNarkowicz(xScaled * ${ut}) : bcAcesHill(xScaled * 2.0 * ${ut})) * kScale;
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
}`, R = "base-curve.transform", ft = st(me), pt = `${ye}
${ve}
${Ke}
${dt}`;
function mt(e) {
	let t = "c = bcApplyCurve(work, 1.0, bcFlags.y);", n = e ? `if (bcFlags.w > 0.5 && slTransformPassValid) {
    c = ${e};
  } else {
    ${t}
  }` : t;
	return `vec3 pipelineToDisplay(vec3 lin) {
  vec3 work = ${A(g)} * bcSanitise(lin);
  vec3 c;
  ${n}
  if (bcFlags.z > 0.5 || bcFlags.w > 0.5) c = bcPostprocess(c);
  return bcEncode(${A(_)} * c);
}`;
}
function ht(e) {
	return {
		id: R,
		name: "Base Curve",
		description: "Base Curve: a curve you draw, then one of four tone-mapping methods (display, kinematic, dynamic, cinematic DRT), colour looks and gamut compression, after Christian Bouhon's base curve.",
		glsl: mt(e?.fused),
		helpers: e?.helpers ? `${pt}\n${e.helpers}` : pt,
		skipBaseCurve: !0,
		skipToneShoulder: !0,
		params: y(k),
		derive: {
			uniforms: x(nt, ft),
			fn: (e) => st(b(k, e))
		},
		...e ? { prepass: e.prepass } : {}
	};
}
var gt = () => tt.map((e) => ({
	key: e,
	glslType: nt[e],
	default: ft[e]
})), _t = null;
function vt(e) {
	_t = e;
}
function z() {
	if (!_t) throw Error("[base-curve] api() called before activate()");
	return _t;
}
function B(e, t, ...n) {
	return z().react.createElement(e, t, ...n);
}
//#endregion
//#region src/panel/capture.ts
function yt(e) {
	return JSON.stringify(e, (e, t) => typeof t == "object" && t && !Array.isArray(t) ? Object.fromEntries(Object.entries(t).sort(([e], [t]) => e < t ? -1 : +(e > t))) : t);
}
function bt(e, t) {
	let n = {
		...e.previewParams ?? e.params,
		displayTransform: null
	}, r = {};
	for (let [t, n] of Object.entries(e.previewParamBag ?? e.paramBag)) t.startsWith("base-curve.transform") || (r[t] = n);
	return yt([
		e.photoId,
		n,
		r,
		t
	]);
}
function xt() {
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
function St(e, t, n = !1) {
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
function Ct(e, t, n, r, i) {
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
var wt = ([e, t, n]) => .2126 * e + .7152 * t + .0722 * n, Tt = (e) => Math.min(1, Math.max(0, wt(e))), V = .001, Et = .025, Dt = .001, Ot = (e, t) => t > 0 ? Math.log(e * t + 1) / Math.log(t + 1) : e, kt = (e, t) => t > 0 ? ((t + 1) ** +e - 1) / t : e, At = (e) => e < 0 ? 0 : e > 1 ? 1 : e;
function jt(e, t) {
	let n = e.findIndex((e) => e[0] > t);
	return n < 0 ? e.length : n;
}
function Mt(e, t, n) {
	if (e.length >= 20) return null;
	let r = jt(e, t), i = r > 0 ? e[r - 1][0] + V : 0, a = r < e.length ? e[r][0] - V : 1;
	if (i > a) return null;
	let o = [Math.min(a, Math.max(i, t)), At(n)];
	return {
		nodes: [
			...e.slice(0, r),
			o,
			...e.slice(r)
		],
		selected: r
	};
}
var Nt = (e, t, n) => e.map((e, r) => r === t ? n : e);
function Pt(e, t, n, r) {
	return {
		nodes: Nt(e, t, n === "x" ? [Ft(e, t, r), e[t][1]] : [e[t][0], At(r)]),
		selected: t
	};
}
function Ft(e, t, n) {
	let r = t > 0 ? e[t - 1][0] + V : 0, i = t < e.length - 1 ? e[t + 1][0] - V : 1;
	return Math.min(Math.max(n, r), Math.max(i, r));
}
var It = (e) => Math.floor(e / 2);
function Lt(e) {
	let t = (e) => (e * 100).toFixed(1), n = Number(((e[1] - e[0]) * 100).toFixed(1));
	return `${t(e[0])} / ${t(e[1])} (${n >= 0 ? "+" : "-"}${Math.abs(n).toFixed(1)})`;
}
var Rt = (e, t, n) => At(Be(F(e, t), n)), zt = 1 / 250, Bt = .001, Vt = (e, t, n) => e < t ? t : e > n ? n : e;
function Ht(e, t, n) {
	let r = 1, i = -1;
	return e.forEach((e, a) => {
		if (e[0] < Bt || e[0] > .999) return;
		let o = Math.abs(Ot(e[0], n) - Ot(t, n));
		o < r && (r = o, i = a);
	}), {
		index: i,
		distance: r
	};
}
function Ut(e, t, n, r, i) {
	let a = Ht(e, n, i), o = e, s = a.index;
	if (s < 0 || a.distance > .0625) {
		let r = Vt(n, Bt, .999), i = Mt(e, r, Rt(e, t, r));
		if (!i) return null;
		o = i.nodes, s = i.selected;
	}
	return {
		nodes: o.map((e, t) => t === s ? [e[0], Vt(e[1] + r, 0, 1)] : e),
		selected: s
	};
}
var Wt = (e, t, n) => (Rt(e, t, n) - n) * 100, Gt = (e) => `${e < 0 ? "-" : "+"}${Math.abs(e).toFixed(1)}%`, H = (e) => `Base Curve ${e.charAt(0).toLowerCase()}${e.slice(1)}`;
//#endregion
//#region src/panel/nodes.ts
function U(e) {
	let t = { node_count: Math.min(e.length, 20) };
	for (let n = 0; n < 20; n++) t[C(n, "x")] = e[n]?.[0] ?? 0, t[C(n, "y")] = e[n]?.[1] ?? 0;
	return t;
}
var W = (e) => he(e), Kt = (e) => `${Number((e * 100).toFixed(1))}%`, qt = (e) => `${e.node_count} nodes`;
function Jt(e, t, n) {
	let [r, i] = W(e)[t];
	return n ? `Node ${t + 1} ${n} ${Kt(n === "x" ? r : i)}` : `Node ${t + 1}: x ${Kt(r)}, y ${Kt(i)}`;
}
var Yt = [
	[0, 0],
	[.5, .5],
	[1, 1]
];
function Xt(e, t = .001) {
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
var Zt = [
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
], Qt = [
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
], $t = {
	"canon eos like": "Canon EOS like",
	"canon eos like alternate": "Canon EOS like alternate",
	"sony alpha like": "Sony Alpha like",
	"kodak easyshare like": "Kodak EasyShare like",
	"konica minolta like": "Konica Minolta like",
	"NIKON D7500": "Nikon D7500"
}, en = (e) => $t[e.name] ?? e.name.charAt(0).toUpperCase() + e.name.slice(1);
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
		...U(e.nodes),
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
	let t = an(Zt, e) ?? an(Qt, e) ?? Qt[0], n = me;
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
var G = (e) => b(k, ae(R, e)), ln = (e) => ie(R, S(k, e));
function K(e, t) {
	let n = G(e), r = {};
	for (let [e, i] of Object.entries(S(k, t))) i !== void 0 && i !== n[e] && (r[e] = i);
	return ie(R, r);
}
re(k);
var un = [
	{
		value: "display",
		label: "Display",
		mode: 0
	},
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
	}
], dn = "defaultMethod", fn = "cinematic", pn = (e) => un.some((t) => t.value === e);
function mn(e, t) {
	if (e === "display") return cn(t);
	let n = un.find((t) => t.value === e)?.mode ?? 3;
	return {
		...me,
		workflow_mode: n,
		shadow_lift: n === 3 ? 0 : 1
	};
}
function hn(e, t) {
	return e.workflow_mode > 0 ? {
		...U(Yt),
		curve_type: 0
	} : {
		...gn(cn(t)),
		curve_type: 0
	};
}
var gn = (e) => {
	let t = {};
	for (let [n, r] of Object.entries(e)) (n === "node_count" || /^n\d+[xy]$/.test(n)) && (t[n] = r);
	return t;
};
function _n(e) {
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
function vn(e, t) {
	return e === "shadow_lift" ? t.workflow_mode === 3 ? 0 : 1 : me[e];
}
function yn(e, t, n) {
	let r = { ...t }, i = t.workflow_mode;
	i !== void 0 && i !== e.workflow_mode && i >= 1 && (r.preserve_colors = 0, e.workflow_mode === 0 && (Object.assign(r, {
		shadow_lift: i === 3 ? 0 : 1,
		highlight_gain: 1,
		contrast_brilliance_power: 1,
		ucs_saturation_balance: .2,
		saturation_boost: 0,
		color_look: 0,
		look_opacity: 1,
		...U(Yt),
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
function bn(e, t = 400) {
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
//#endregion
//#region src/panel/store.ts
var xn = null;
function Sn() {
	xn = z().stores.create((e) => ({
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
var Cn = () => xn !== null;
function q() {
	if (!xn) throw Error("[base-curve] store() called before activate()");
	return xn;
}
var wn = H("Curve"), Tn = {
	encoding: "linear",
	primaries: "rec2020"
}, En = xt(), Dn = -Infinity, On = bn(() => void Fn(), 250), J = null;
function kn(e) {
	let t = q().getState().view.nonce, n = e.previewParams ?? e.params, r = e.previewParamBag ?? e.paramBag;
	if (J && J.params === n && J.bag === r && J.photo === e.photoId && J.nonce === t) return J.key;
	let i = bt(e, t);
	return J = {
		params: n,
		bag: r,
		photo: e.photoId,
		nonce: t,
		key: i
	}, i;
}
function An() {
	let e = En.peek(kn(z().stores.useDevelopStore.getState()));
	return e && e.nonce === q().getState().view.nonce ? e : null;
}
async function jn(e = !1) {
	let t = z(), n = t.develop.captureFloatFrame, { rect: r, nonce: i } = q().getState().view;
	if (!n || !r) return null;
	let a = t.stores.useDevelopStore.getState();
	if (!a.photoId) return null;
	let o = kn(a);
	try {
		let t = a.previewParamBag ? {
			point: "scene",
			space: Tn,
			paramBag: a.previewParamBag
		} : {
			point: "scene",
			space: Tn
		};
		return await En.ensure(o, r, i, () => n(a.previewParams ?? a.params, t), e);
	} catch {
		return null;
	}
}
function Mn() {
	On.cancel(), En.clear(), Dn = -Infinity;
}
function Nn() {
	Dn = Date.now();
	let { mode: e, cursor: t, pickArea: n, setCursor: r } = q().getState();
	e === "hover" && t ? (t.abscissa !== null && r({
		local: t.local,
		abscissa: null
	}), On.touch()) : e === "pick" && n && On.touch();
}
function Pn() {
	Date.now() - Dn >= 250 ? Fn() : On.touch();
}
async function Fn() {
	let e = z().stores.useDevelopStore, t = e.getState().photoId, n = await jn();
	if (!n || e.getState().photoId !== t) return;
	let { mode: r, cursor: i, setCursor: a } = q().getState();
	Bn(n), r === "hover" && i && a({
		local: i.local,
		abscissa: In(n, i.local)
	});
}
var In = (e, t) => {
	let n = St(t, e.rect);
	return n ? Tt(Ct(e.frame, n.u, n.v, n.u, n.v)) : null;
}, Ln = (e, t, n) => e.toImage ? e.toImage(n.x, n.y) : {
	x: (n.x - t.x) / t.w,
	y: (n.y - t.y) / t.h
}, Rn = (e, t, n) => e.toScreen ? e.toScreen(n.x, n.y) : {
	x: t.x + n.x * t.w,
	y: t.y + n.y * t.h
};
function zn(e, t, n) {
	let r = St(t, e.rect), i = St(n, e.rect, !0);
	return r && i ? wt(Ct(e.frame, r.u, r.v, i.u, i.v)) : null;
}
function Bn(e) {
	let { mode: t, pickArea: n, view: r, setPicked: i } = q().getState();
	if (t !== "pick" || !n || e.nonce !== r.nonce) return;
	let a = zn(e, Rn(r, e.rect, n.from), Rn(r, e.rect, n.to));
	a !== null && i(a, n);
}
function Vn(e) {
	let t = z(), { useRef: n, useState: r } = t.react, i = n(null), [a, o] = r(null), s = (e) => t.develop.framePoint(e.currentTarget, e.clientX, e.clientY), c = async (e, n) => {
		let r = t.stores.useDevelopStore, i = r.getState().photoId, a = await jn(!0), { mode: o, view: s, setPicked: c } = q().getState();
		if (!a || o !== "pick" || a.nonce !== s.nonce || r.getState().photoId !== i) return;
		let l = St(n, a.rect, !0);
		if (!l) return;
		let u = {
			x: a.rect.x + l.u * a.rect.w,
			y: a.rect.y + l.v * a.rect.h
		}, d = zn(a, e, u);
		d !== null && c(d, {
			from: Ln(s, a.rect, e),
			to: Ln(s, a.rect, u)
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
	return B("div", {
		"data-testid": "bc-pick",
		style: f,
		onPointerDown: l,
		onPointerMove: u,
		onPointerUp: d,
		onLostPointerCapture: () => (i.current = null, o(null))
	}, p ? B("div", {
		"data-testid": "bc-pick-area",
		style: {
			position: "absolute",
			left: Math.min(p.x0, p.x1),
			top: Math.min(p.y0, p.y1),
			width: Math.abs(p.x1 - p.x0),
			height: Math.abs(p.y1 - p.y0),
			border: `1px dashed ${t.ui.tokens.warning}`,
			pointerEvents: "none"
		}
	}) : null);
}
function Hn(e) {
	let t = z(), { useEffect: n, useRef: r, useState: i } = t.react, a = t.stores.useDevelopStore, o = q(), s = o((e) => e.cursor), c = a((e) => e.paramBag), l = r(null), [u] = i(() => t.develop.createWheelSteps()), d = r(!1), f = r(bn(() => {
		u.reset(), d.current && (d.current = !1, a.getState().commitEdit(wn, { detail: qt(G(a.getState().paramBag)) }));
	}, 400)).current;
	n(() => () => f.flush(), []), n(() => {
		let e = l.current;
		if (!e) return;
		let t = (e) => {
			if (e.ctrlKey || e.metaKey) return;
			let t = q().getState().cursor;
			if (!t || t.abscissa === null || e.deltaX === 0 && e.deltaY === 0) return;
			e.preventDefault(), e.stopPropagation(), f.touch();
			let n = u.push(e);
			for (let e = 0; e < Math.abs(n); e++) {
				let e = G(a.getState().paramBag), r = Ut(W(e), e.curve_type, t.abscissa, Math.sign(n) * zt, q().getState().graphScale);
				if (!r) break;
				a.getState().setDynParams(K(a.getState().paramBag, U(r.nodes))), q().getState().setSelected(r.selected), d.current = !0;
			}
		};
		return e.addEventListener("wheel", t, { passive: !1 }), () => e.removeEventListener("wheel", t);
	}, []);
	let p = (e) => {
		let n = t.develop.framePoint(e.currentTarget, e.clientX, e.clientY), r = An();
		o.getState().setCursor({
			local: n,
			abscissa: r ? In(r, n) : null
		}), r || Pn();
	}, m = G(c), h = s && s.abscissa !== null ? Gt(Wt(W(m), m.curve_type, s.abscissa)) : null;
	return B("div", {
		ref: l,
		"data-testid": "bc-hover",
		style: {
			position: "absolute",
			inset: 0,
			cursor: t.cursors.resolve("crosshair")
		},
		onPointerMove: p,
		onPointerLeave: () => o.getState().setCursor(null)
	}, s && h ? B("div", {
		"data-testid": "bc-hover-readout",
		style: {
			position: "absolute",
			left: s.local.x + 14,
			top: s.local.y + 14,
			padding: "1px 5px",
			borderRadius: 3,
			background: t.ui.tokens.surface1,
			color: t.ui.tokens.textPrimary,
			border: `1px solid ${t.ui.tokens.borderSubtle}`,
			boxShadow: t.ui.tokens.shadowOverlay,
			pointerEvents: "none",
			whiteSpace: "nowrap"
		}
	}, B(t.ui.Text, { size: "xs" }, h)) : null);
}
function Un(e) {
	let t = q()((e) => e.mode);
	return t === "pick" ? B(Vn, e) : t === "hover" ? B(Hn, e) : null;
}
var Wn = {
	overlay: Un,
	zoomable: !0,
	onEscape: () => q().getState().setMode(null)
};
function Gn() {
	return q().subscribe((e, t) => {
		e.mode !== null != (t.mode !== null) && z().develop.setCanvasTool(e.mode ? Wn : null);
	});
}
var Kn = (e) => e === "develop" || new URLSearchParams(window.location.search).get("detached") === "develop";
function qn() {
	let e = z(), { useEffect: t, useRef: n } = e.react, r = e.stores.useDevelopStore, i = e.develop.useDevelopOverlay(), a = e.stores.useUIStore((e) => e.activeModule), o = r((e) => e.photoId), s = r((e) => e.params.displayTransform);
	e.stores.usePipelineStore((e) => e.activeId);
	let c = r((e) => e.params), l = r((e) => e.paramBag), u = q()((e) => e.mode), d = e.develop.useCanvasToolHeld(), f = n(null), p = Kn(a) && o !== null && e.pipelines.effectiveId(s) === "base-curve.transform";
	return t(() => {
		q().getState().setView({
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
		q().getState().reset(), Mn();
	}, [o]), t(() => {
		u && (!d || !p) && q().getState().setMode(null);
	}, [
		u,
		d,
		p
	]), t(() => () => {
		q().getState().mode && q().getState().setMode(null);
	}, []), t(() => {
		u || Mn();
	}, [u]), t(() => {
		let e = kn(r.getState()), t = f.current === null, n = e !== f.current;
		f.current = e, n && !t && Nn();
	}, [
		i.nonce,
		i.rect,
		c,
		l
	]), null;
}
//#endregion
//#region src/panel/auto.ts
var Y = Math.fround;
function Jn(e) {
	let t = /* @__PURE__ */ new Uint32Array(256), n = Y(2.2);
	for (let r = 0; r + 3 < e.length; r += 4) {
		let i = Y(Y(e[r] / 255) ** +n), a = Y(Y(e[r + 1] / 255) ** +n), o = Y(Y(e[r + 2] / 255) ** +n), s = Y(Y(Y(Y(.2126) * i) + Y(Y(.7152) * a)) + Y(Y(.0722) * o)), c = Math.trunc(Y(s * 255));
		t[c < 0 ? 0 : c > 255 ? 255 : c]++;
	}
	return t;
}
function Yn(e, t, n) {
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
	]).map(Y), a = (t ? [
		.035,
		.15,
		.45,
		.75,
		.9
	] : [
		.035,
		.5,
		.95
	]).map(Y), o = Array.from({ length: r + 2 }, () => [0, 0]);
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
	]).map(Y));
	let c = 0, l = 0;
	for (let u = 0; u < 256 && l < r; u++) {
		c += e[u];
		let d = Y(Y(c) / Y(s));
		for (; l < r && d >= i[l];) {
			let e = Y(t ? l <= 3 ? .6 : .4 : n ? .45 : .3), r = Y(Y(u) / 255), i = Y(a[l] + Y(Y(r - a[l]) * e));
			l > 0 && i <= o[l][0] ? i = Y(o[l][0] + Y(.01)) : l === 0 && i <= 0 && (i = Y(.01)), o[l + 1] = [Math.min(i, Y(.99)), a[l]], l++;
		}
	}
	for (; l < r; l++) {
		let e = o[l][0];
		o[l + 1] = [Y(e + Y(Y(1 - e) / Y(r + 1 - l))), a[l]];
	}
	return o;
}
function Xn(e, t, n) {
	return {
		...U(Xt(Yn(e, t, n))),
		curve_type: 2
	};
}
async function Zn(e) {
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
var X = (e, t, n, r, i, a, o) => ({
	key: e,
	label: t,
	short: n,
	unit: "%",
	scale: 100,
	offset: 0,
	min: r * 100,
	max: i * 100,
	step: a,
	tip: o
}), Qn = {
	look_opacity: X("look_opacity", "Look opacity", "Look opacity", 0, 1, 1, "Sets the strength of the chosen colour look."),
	highlight_gain: {
		key: "highlight_gain",
		label: "Highlight gain",
		short: "Highlights",
		unit: "%",
		scale: 100,
		offset: -100,
		min: -75,
		max: 75,
		step: 1,
		tip: "Adjusts the gain before tone mapping. Higher values push more of the photo into the highlight compression."
	},
	shadow_lift: {
		key: "shadow_lift",
		label: "Shadow correction",
		short: "Shadows",
		unit: "%",
		scale: 100,
		offset: -100,
		min: -75,
		max: 75,
		step: 1,
		tip: "Adjusts the brightness of the shadows. Positive values lift them and negative values darken them."
	},
	contrast_brilliance_power: {
		key: "contrast_brilliance_power",
		label: "Contrast",
		short: "Contrast",
		unit: "%",
		scale: 400,
		offset: -400,
		min: -100,
		max: 100,
		step: 1,
		tip: "Adjusts contrast in Cinematic DRT, on lightness and colour together (Oklab)."
	},
	exposure_stops: {
		key: "exposure_stops",
		label: "Exposure shift",
		short: "Shift",
		scale: 1,
		offset: 0,
		min: .01,
		max: 4,
		step: .01,
		tip: "Sets how many stops apart the blended copies are pushed."
	},
	exposure_bias: {
		key: "exposure_bias",
		label: "Exposure bias",
		short: "Bias",
		scale: 1,
		offset: 0,
		min: -1,
		max: 1,
		step: .01,
		tip: "Sets which way the copies are pushed. At -1 they go darker, to hold the highlights; at +1 brighter, to open the shadows; at 0 both ways."
	},
	saturation_boost: X("saturation_boost", "Saturation boost", "Saturation", -1, 1, 1, "Raises or lowers colour saturation across the photo."),
	ucs_saturation_balance: X("ucs_saturation_balance", "Saturation balance", "Balance", -.75, .75, 1, "Balances saturation between shadows and highlights (JzAzBz in Kinematic and Dynamic, Oklab in Cinematic DRT). Moving right boosts the shadows' saturation and tames the highlights'; moving left does the reverse."),
	highlight_corr: X("highlight_corr", "Highlight hue/sat", "Hue/sat", -1, 1, 1, "Corrects hue and saturation in the highlights to reduce colour shifts, such as salmon sunsets or magenta blues."),
	use_rolloff: X("use_rolloff", "Highlight roll-off", "Roll-off", 0, 1, 1, "Desaturates the highlights gradually from 80% brightness up, so colours don't clip."),
	gamut_strength: X("gamut_strength", "Compression smoothness", "Smoothness", 0, 1, .1, "Sets how high in the highlights the compression starts. Lower values keep more saturation but may clip; higher values roll the brightest colours off smoothly and leave the midtones alone."),
	purity_boost: X("purity_boost", "Purity boost", "Purity", -.5, 1, .5, "Boosts colour purity after gamut compression, staying within the gamut without shifting hue. Negative values compress further."),
	gamut_threshold_c: X("gamut_threshold_c", "Threshold cyan", "Threshold C", 0, 1, .5, "Sets how much of the colour range, from neutral outward, compression leaves alone for cyan and red hues. Higher values protect more colours but may leave some colours outside the gamut."),
	gamut_threshold_m: X("gamut_threshold_m", "Threshold magenta", "Threshold M", 0, 1, .5, "Sets how much of the colour range, from neutral outward, compression leaves alone for magenta and green hues."),
	gamut_threshold_y: X("gamut_threshold_y", "Threshold yellow", "Threshold Y", 0, 1, .5, "Sets how much of the colour range, from neutral outward, compression leaves alone for yellow and blue hues."),
	gamut_limit_c: X("gamut_limit_c", "Limit cyan", "Limit C", 0, 1, .5, "Sets how far outside the gamut cyan and red colours can be and still be brought in. Higher values compress more and give more saturated results."),
	gamut_limit_m: X("gamut_limit_m", "Limit magenta", "Limit M", 0, 1, .5, "Sets how far outside the gamut magenta and green colours can be and still be brought in."),
	gamut_limit_y: X("gamut_limit_y", "Limit yellow", "Limit Y", 0, 1, .5, "Sets how far outside the gamut yellow and blue colours can be and still be brought in.")
}, $n = (e, t) => t * e.scale + e.offset, er = (e, t) => (t - e.offset) / e.scale, tr = {
	key: "preserve_colors",
	label: "Preserve colours",
	tip: "Sets how the curve treats colour when it adds contrast: per channel, or through a norm that keeps hue.",
	options: ue.map(D)
}, nr = {
	key: "workflow_mode",
	label: "Workflow mode",
	tip: "Sets the tone-mapping method applied after the curve.",
	options: le.map(D)
}, rr = {
	key: "color_look",
	label: "Colour look",
	tip: "Applies a colour style, with its own opacity. Neutral applies none.",
	options: T.map(fe)
}, ir = {
	key: "exposure_fusion",
	label: "Fusion",
	tip: "Blends the photo with copies of itself pushed apart by Shift stops, to compress a high dynamic range. It works best on a photo exposed for the highlights.",
	options: E.map(D)
}, ar = "Blends the photo with copies of itself pushed apart by Shift stops, to compress a high dynamic range.\nIn the scene methods the blend works on linear scene light, before the tone mapping.", or = {
	key: "color_space",
	label: "Colour space",
	tip: "Sets the colour space whose weights measure brightness for the tone mapping.\nIt doesn't control gamut compression; the gamut sliders do that.\n\nsRGB (Rec.709) has standard weights and a narrow gamut, Adobe RGB a medium gamut, and Rec.2020 the widest, suited to HDR.",
	options: de
}, sr = "Sets the method \"Use Base Curve\" and Reset start from. Display starts from the camera's own curve, or its maker's when the camera has none.", cr = "Shows or hides gamut compression for colours outside the gamut, in the scene methods.\nIt suits Kinematic and Dynamic best, which work in JzAzBz.\nCinematic DRT works in Oklab and needs no gamut handling, but the sliders still apply to it.", lr = {
	x: "Sets the horizontal position of the selected node, from 0 at the left of the graph to 100 at the right.",
	y: "Sets the vertical position of the selected node, from 0 at the bottom of the graph to 100 at the top."
}, ur = "Sets the graph's log scale: 0 is linear, and higher values spread out the shadows.", dr = {
	min: 0,
	max: 40,
	step: .1
}, Z = {
	auto: "Calculates a curve automatically from the camera's embedded preview: 5 nodes, or 7 in Display.",
	bright: "Calculates a curve for bright or high-key scenes from the camera's embedded preview.",
	pick: "Picks luminance from the image to show on the curve. Click for a point, or drag for an area.",
	hover: "Adjusts the curve directly on the image.\nMove the pointer over the image and use the scroll wheel.\nA node is added automatically at the nearest position.",
	nodes: "Shows or hides the node position sliders below the curve graph.",
	noPreview: "This photo has no embedded preview to calculate a curve from.",
	noApi: "This version of Safelight can't read a photo's embedded preview."
}, fr = {
	add: H("Add node"),
	move: H("Curve"),
	remove: H("Delete node"),
	flatten: H("Reset node")
}, pr = (e) => e < 0 ? 0 : e > 1 ? 1 : e, mr = (e) => ({
	toPlot: (t) => Ot(t, e),
	fromPlot: (t) => kt(t, e)
});
function hr(e, t, n) {
	let r = [];
	return e !== null && e > 0 && r.push({
		x: Math.min(e, 1),
		color: n
	}), t !== null && r.push({
		x: t,
		onCurve: !0
	}), r;
}
function gr({ camera: e }) {
	let t = z(), n = t.develop.useParamScope(), r = q(), i = r((e) => e.selected), a = r((e) => e.graphScale), o = r((e) => e.picked), s = r((e) => e.cursor?.abscissa ?? null), c = t.ui.useResolvedTokens(), l = G(n.getParams()), u = W(l), d = F(u, l.curve_type), f = (e) => {
		let t = U(e.map((e) => [e.x, e.y]));
		n.setParams(K(n.getParams(), t));
	}, p = () => {
		n.setParams(K(n.getParams(), hn(G(n.getParams()), e))), q().getState().setSelected(It(G(n.getParams()).node_count)), n.commit(H("Reset curve"), { detail: qt(G(n.getParams())) });
	}, m = t.i18n.useT();
	return B(t.components.NodeCurveEditor, {
		label: m("Base curve"),
		nodes: u.map(([e, t]) => ({
			x: e,
			y: t
		})),
		aspect: 1,
		evaluate: (e) => pr(Be(d, e)),
		axis: mr(a),
		minGap: V,
		minNodes: 2,
		maxNodes: 20,
		addGap: Et,
		keyStep: Dt,
		wheelStep: Dt,
		dragPastRemoves: !0,
		endsToCorners: !0,
		selected: i,
		onSelect: (e) => q().getState().setSelected(e),
		selectOnHover: !0,
		readout: (e) => Lt([e.x, e.y]),
		markers: hr(o, s, c.warning),
		onChange: f,
		onCommit: (e) => {
			let t = G(n.getParams()), r = q().getState().selected, i = (e === "move" || e === "flatten") && r >= 0 && r < t.node_count;
			n.commit(fr[e], { detail: i ? Jt(t, r) : qt(t) });
		},
		onReset: p
	});
}
//#endregion
//#region src/panel/Panel.ts
var _r = "Base Curve", vr = "This photo uses another display transform. Switch to Base Curve to edit its settings here.", yr = "This photo uses the older processing, so Safelight's own highlight shoulder still runs before the transform. Use Update processing in Develop's status bar to give the transform the full range.", br = "This version of Safelight can't measure the scene before the display transform.", xr = "Gamut and options", Sr = {
	auto: "Auto curve",
	bright: "Bright scene"
}, Cr = "gamutOpen", wr = { padding: 12 }, Tr = (e) => (String(e).split(".")[1] ?? "").length, Er = (e, t) => Number((Math.round(e / t) * t).toFixed(Tr(t))), Dr = () => z().catalog.useActivePhoto();
function Or(e) {
	let t = z(), n = e?.exif, r = n?.cameraMake ?? "", i = n?.cameraModel ?? "";
	return t.react.useMemo(() => ({
		maker: r,
		model: i
	}), [r, i]);
}
function kr() {
	let e = z(), t = e.stores.useDevelopStore.getState().photoId, n = e.stores.useCatalogStore.getState().photos.find((e) => e.id === t)?.exif;
	return {
		maker: n?.cameraMake ?? "",
		model: n?.cameraModel ?? ""
	};
}
function Ar() {
	let e = z().settings.get(dn, fn);
	return pn(e) ? e : fn;
}
var jr = () => D(le[G(z().stores.useDevelopStore.getState().paramBag).workflow_mode]);
function Mr() {
	let e = z().stores.useDevelopStore.getState();
	e.setParam("displayTransform", R), e.setDynParams(K(e.paramBag, mn(Ar(), kr()))), e.commitEdit("Display transform", { detail: jr() });
}
function Nr() {
	let e = z(), t = e.stores.useDevelopStore.getState();
	e.pipelines.effectiveId(t.params.displayTransform) === "base-curve.transform" && (t.setDynParams(K(t.paramBag, mn(Ar(), kr()))), q().getState().setSelected(-1), t.commitEdit(`Reset ${_r}`, { detail: jr() }));
}
function Pr() {
	let e = z().ui, t = z().i18n.useT();
	return B(e.Row, {
		gap: 6,
		wrap: !0,
		style: wr
	}, B(e.Button, {
		onClick: Mr,
		title: t(vr)
	}, t("Use Base Curve")));
}
function Fr() {
	let e = z(), { useDevelopStore: t, usePipelineStore: n } = e.stores, r = t((e) => e.params.displayTransform), i = t((e) => e.params.processVersion), a = t((e) => e.photoId);
	return n((e) => e.activeId), e.pipelines.effectiveId(r) === "base-curve.transform" ? B(Vr, {
		key: a,
		processVersion: i
	}) : B(Pr, null);
}
var Ir = () => typeof z().catalog?.embeddedPreview == "function", Lr = new Set(".nef .cr2 .cr3 .arw .arq .dng .orf .raf .pef .srw .rw2 .iiq .3fr .nrw .kdc .mos .mrw .erf .sr2 .x3f .srf .dcr .rwl .fff .gpr .mef .crw .raw .mdc".split(" ")), Rr = (e) => Lr.has(e.slice(e.lastIndexOf(".")).toLowerCase()), zr = "Couldn't read this photo's embedded preview, so the curve is unchanged.";
function Br(e) {
	let t = z().ui;
	typeof t.notify == "function" && t.notify({
		message: z().i18n.t(e),
		tone: "warning"
	});
}
function Vr({ processVersion: e }) {
	let t = z(), { useEffect: n, useRef: r, useState: i } = t.react, a = t.ui, o = t.i18n.useT(), s = t.stores.useDevelopStore, c = t.develop.useParamScope(), l = q(), u = l((e) => e.slidersVisible), d = l((e) => e.mode), f = l((e) => e.selected), p = l((e) => e.lastSelected), m = l((e) => e.graphScale), h = Dr(), ee = Or(h), [, te] = i(0), g = G(c.getParams()), _ = _n(g), v = r(g.color_look !== 0), y = typeof t.develop.captureFloatFrame == "function";
	n(() => () => {
		q().getState().mode && q().getState().setMode(null);
	}, []);
	let ne = () => G(c.getParams()), b = (e, t, n, r = !0) => {
		let i = r ? yn(ne(), e, v.current) : {
			patch: e,
			lookPicked: v.current
		};
		v.current = i.lookPicked, c.setParams(K(c.getParams(), i.patch)), c.commit(H(t), { detail: n });
	}, re = async (e) => {
		let n = s.getState().photoId;
		if (!n) return;
		let r = () => {
			let e = s.getState();
			return e.photoId === n && t.pipelines.effectiveId(e.params.displayTransform) === "base-curve.transform";
		}, i = null;
		try {
			let e = await t.catalog.embeddedPreview(n);
			i = e ? await Zn(e) : null;
		} catch {
			i = null;
		}
		if (!r()) return;
		if (!i) return Br(zr);
		let a = s.getState();
		a.setDynParams(K(a.paramBag, Xn(Jn(i.data), G(a.paramBag).workflow_mode === 0, e))), l.getState().setSelected(-1), a.commitEdit(H(e ? Sr.bright : Sr.auto), { detail: qt(G(s.getState().paramBag)) });
	}, x = (e) => {
		let n = Qn[e], r = Er($n(n, g[e]), n.step);
		return B(t.components.Slider, {
			key: e,
			label: o(n.short),
			title: o(n.unit ? "{name}, in percent. {tip}" : "{name}. {tip}", {
				name: o(n.label),
				tip: o(n.tip)
			}),
			value: r,
			min: Math.min(n.min, r),
			max: Math.max(n.max, r),
			step: n.step,
			defaultValue: $n(n, vn(e, g)),
			onChange: (t) => c.setParams(ln({ [e]: er(n, t) })),
			onCommit: () => c.commit(H(n.short))
		});
	}, S = (e, t, n = e.tip) => B(a.Field, {
		key: e.key,
		label: o(e.label)
	}, B(a.Select, {
		ariaLabel: o(e.label),
		title: o(n),
		value: String(t),
		options: e.options.map((t, n) => ({
			value: String(n),
			label: e === or ? t : o(t)
		})),
		onChange: (t) => b({ [e.key]: Number(t) }, e.label, e.options[Number(t)])
	})), ie = (e) => e.filter((e) => nn(e, ee.maker, ee.model)), ae = (e) => {
		let t = en(e), n = /^(.+) like( alternate)?$/.exec(t);
		return n ? o(n[2] ? "{maker} like alternate" : "{maker} like", { maker: n[1] }) : o(t);
	}, C = () => {
		let e = (e, t, n) => ({
			value: `${e}:${t.name}`,
			label: n
		}), t = ie(Zt);
		return B(a.Select, {
			key: "presets",
			ariaLabel: o("Presets"),
			placeholder: o("Presets"),
			value: "",
			groups: [...t.length ? [{
				title: o("Camera"),
				items: t.map((t) => e("camera", t, en(t)))
			}] : [], {
				title: o("Maker"),
				items: Qt.map((t) => e("maker", t, ae(t)))
			}],
			onChange: (e) => {
				let t = [...Zt.map((e) => ["camera", e]), ...Qt.map((e) => ["maker", e])].find(([t, n]) => `${t}:${n.name}` === e)?.[1];
				t && (v.current = !1, b(sn(t), `Preset: ${en(t)}`, `${t.nodes.length} nodes`, !1));
			}
		});
	}, oe = Ir(), w = !oe || !(h && Rr(h.filename)), se = (e) => o(oe ? w ? Z.noPreview : e : Z.noApi), ce = (e) => l.getState().setMode(d === e ? null : e), le = B(a.Row, {
		key: "tools",
		gap: 4,
		wrap: !0
	}, B(a.Button, {
		size: "sm",
		disabled: w,
		title: se(Z.auto),
		onClick: () => void re(!1)
	}, o(Sr.auto)), B(a.Button, {
		size: "sm",
		disabled: w,
		title: se(Z.bright),
		onClick: () => void re(!0)
	}, o(Sr.bright)), B(a.Button, {
		size: "sm",
		active: d === "pick",
		disabled: !y,
		title: o(y ? Z.pick : br),
		onClick: () => ce("pick")
	}, o("Pick luminance")), B(a.Button, {
		size: "sm",
		active: d === "hover",
		disabled: !y,
		title: o(y ? Z.hover : br),
		onClick: () => ce("hover")
	}, o("Adjust on image")), B(a.Button, {
		size: "sm",
		active: u,
		title: o(Z.nodes),
		onClick: () => l.getState().setSlidersVisible(!u)
	}, o("Node sliders"))), ue = () => {
		let e = W(g);
		if (!u || e.length === 0) return null;
		let n = f >= 0 ? f : p >= 0 ? p : It(e.length), r = Math.min(n, e.length - 1), i = (n, i) => B(t.components.Slider, {
			key: n,
			label: o(i),
			title: o("{name}, in percent. {tip}", {
				name: o(i),
				tip: o(lr[n])
			}),
			value: Er(e[r][n === "x" ? 0 : 1] * 100, .1),
			min: 0,
			max: 100,
			step: .1,
			defaultValue: 50,
			onChange: (e) => {
				c.setParams(K(c.getParams(), U(Pt(W(ne()), r, n, e / 100).nodes))), l.getState().setSelected(r);
			},
			onCommit: () => c.commit(H(i), { detail: Jt(G(c.getParams()), r, n) })
		});
		return B(a.Stack, {
			key: "node-sliders",
			gap: 2
		}, i("x", "Node x"), i("y", "Node y"));
	}, T = (e, t) => {
		let n = t.filter(Boolean);
		return n.length ? B(a.Stack, {
			key: e,
			gap: 2
		}, ...n) : null;
	}, de = () => B(a.Field, {
		key: "default-method",
		label: o("Default method")
	}, B(a.Select, {
		ariaLabel: o("Default method"),
		title: o(sr),
		value: Ar(),
		options: un.map((e) => ({
			value: e.value,
			label: o(e.label)
		})),
		onChange: (e) => {
			t.settings.set(dn, e), te((e) => e + 1);
		}
	})), E = t.settings.get(Cr, !1), D = B(a.Section, {
		key: "gamut",
		title: o(xr),
		right: B(a.Button, {
			variant: "ghost",
			size: "sm",
			title: o(cr),
			"aria-label": o(E ? "Hide gamut and options" : "Show gamut and options"),
			onClick: () => {
				t.settings.set(Cr, !E), te((e) => e + 1);
			}
		}, o(E ? "Hide" : "Show"))
	}, E ? B(a.Stack, { gap: 6 }, ..._.gamut ? [T("gamut-sliders", [
		x("gamut_strength"),
		x("purity_boost"),
		x("gamut_threshold_c"),
		x("gamut_threshold_m"),
		x("gamut_threshold_y"),
		x("gamut_limit_c"),
		x("gamut_limit_m"),
		x("gamut_limit_y")
	]), S(or, g.color_space)] : [], de()) : null), fe = g.workflow_mode >= 1 ? ar : ir.tip;
	return B(a.Stack, {
		gap: 6,
		style: wr
	}, (e ?? 1) < 2 ? B("span", {
		key: "older",
		title: o(yr)
	}, B(a.Badge, null, o("Older processing"))) : null, C(), B(gr, { camera: ee }), B(t.components.Slider, {
		key: "scale",
		label: o("Graph scale"),
		title: o(ur),
		value: Er(m, dr.step),
		min: dr.min,
		max: dr.max,
		step: dr.step,
		defaultValue: 0,
		onChange: (e) => l.getState().setGraphScale(e)
	}), le, ue(), _.preserveColours ? S(tr, g.preserve_colors) : null, S(nr, g.workflow_mode), T("method-sliders", [
		_.highlightGain ? x("highlight_gain") : null,
		_.shadowLift ? x("shadow_lift") : null,
		_.contrast ? x("contrast_brilliance_power") : null,
		_.saturation ? x("saturation_boost") : null,
		_.saturation ? x("ucs_saturation_balance") : null,
		_.highlightCorr ? x("highlight_corr") : null,
		_.rolloff ? x("use_rolloff") : null
	]), S(rr, g.color_look), T("look-sliders", [_.lookOpacity ? x("look_opacity") : null]), S(ir, g.exposure_fusion, fe), T("fusion-sliders", [_.fusionDetail ? x("exposure_stops") : null, _.fusionDetail ? x("exposure_bias") : null]), D);
}
//#endregion
//#region src/fusion/layout.ts
var Q = {
	idle: 0,
	g1: 1,
	w0: 2,
	w1: 3,
	build: 4,
	assemble: 5,
	final: 6
}, Hr = `precision highp int;
${ye}
${Ke}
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
  kind = ${Q.idle};
  level = 0;
  if (t < 2) return;
  if (t == 2) {
    kind = ${Q.g1};
    level = 1;
  } else if (t == 3) {
    kind = ${Q.w0};
  } else if (t == 4) {
    kind = ${Q.w1};
    level = 1;
  } else if (t <= levels + 2) {
    kind = ${Q.build};
    level = t - 3;
  } else if (t <= 2 * levels + 1) {
    kind = ${Q.assemble};
    level = 2 * levels + 2 - t;
  } else {
    kind = ${Q.final};
  }
}
// The rows a draw writes: its block's, whole rows.
ivec4 bfRegion() {
  ivec2 frame = bfFrame();
  int levels = bfLevelCount(frame);
  int kind;
  int level;
  bfSchedule(levels, kind, level);
  if (kind == ${Q.final}) return ivec4(0, 0, frame);
  if (kind == ${Q.idle} || !bfFits(frame, levels)) return ivec4(0);
  if (kind == ${Q.w0}) return ivec4(0, 0, frame.x, bfW0Rows(frame));
  ivec2 size;
  int start;
  bfLevel(frame, level, size, start);
  if (kind == ${Q.assemble}) {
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
vec3 bfWork(highp ivec2 q) { return ${A(g)} * bcSanitise(fetchInput(q)); }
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
// w_1,e: gauss_reduce of level 0's weights, slot e.
float bfReduceW0(ivec2 frame, ivec2 at, int e) {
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
  return w;
}
// G1 stores G_1,e; A1 stores it again (G1's own block is two draws back by
// then) with w_1,e. One function for both, so the program holds one copy of
// the 25 curved taps.
vec4 bfLevelOne(ivec2 frame, ivec2 at, int e, bool weighted) {
  if (e >= bfExposures()) return vec4(0.0);
  vec3 g = bfReduceInput(frame, at, e);
  float w = 0.0;
  if (weighted) w = bfReduceW0(frame, at, e);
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
  bool fused = fetchPrev4(ivec2(0)).x > 1.25 && bfFits(frame, levels);
  int exposures = fused ? bfExposures() : 1;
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
    vec3 c0 = vec3(0.0);
    if (s < exposures) {
      c0 = bcApplyCurve(work, fused ? bfMul(s) : 1.0, norm);
      if (!fused) return vec4(bfStore(vec4(c0, 1.0)).rgb, 1.0);
    }
    vec4 x = bfExpand(start2, size1.x, q, frame, s, frame.x);
    out1 += x.w * bfOneHot(s).xyz;
    if (s < exposures) {
      vec3 lap = c0 - x.rgb;
      float w = bfFeatures(c0) * bfContrast(lap);
      comb += w * lap;
      weight += w;
    }
  }
  vec3 blended = weight > 1.0e-8 ? comb / weight : comb;
  return vec4(bfStore(vec4(max(blended + out1, vec3(0.0)), 1.0)).rgb, 1.0);
}
`, $ = {
	levelOne: `c = bfLevelOne(frame, at, e, kind == ${Q.w1});`,
	w0: "c = bfW0(frame, q);",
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
if (kind == ${Q.final}) {
  ${$.final}
} else if (kind != ${Q.idle} && bfFits(frame, levels)) {
  if (kind == ${Q.w0}) {
    ${$.w0}
  } else {
    ivec2 size;
    int start;
    bfLevel(frame, level, size, start);
    if (kind == ${Q.assemble}) {
      ivec2 next;
      bfLevel(frame, level + 1, next, start);
    }
    int rel = (q.y - start) * frame.x + q.x;
    if (rel >= 0 && rel < 3 * size.x * size.y) {
      int p = rel / 3;
      int e = rel - 3 * p;
      ivec2 at = ivec2(p - (p / size.x) * size.x, p / size.x);
      if (kind == ${Q.g1} || kind == ${Q.w1}) {
        ${$.levelOne}
      } else if (kind == ${Q.build}) {
        ${$.build}
      } else {
        ${$.assemble}
      }
    }
  }
}
`, Wr = "return bfRegion();", Gr = () => ({
	key: "bcFusion",
	glslType: "vec4",
	default: ft.bcFusion
});
function Kr() {
	return [Gr(), ...gt()];
}
function qr() {
	return {
		prepass: {
			passes: [{
				glsl: Ur,
				helpers: Hr,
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
	vt(e), e.registerPipeline(ht(qr())), Sn(), e.registerPanel({
		id: Jr,
		title: _r,
		component: Fr,
		defaultDock: {
			module: "develop",
			direction: "right",
			order: 4,
			width: 268
		},
		modules: ["develop"],
		onReset: Nr
	}), e.registerSlot({
		id: Yr,
		slot: "develop-canvas-overlay",
		component: qn,
		order: 56
	}), Xr?.(), Xr = Gn();
}
function Qr() {
	Cn() && q().getState().setMode(null), Xr?.(), Xr = null, Mn();
}
//#endregion
export { Zr as activate, Qr as deactivate };

//# sourceMappingURL=index.js.map