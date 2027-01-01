// Character, creature and weapon models, built from lofted shells on a shared rig.
import { Mesh, MAT, spline, rgb } from './mesh.js';
import { B, humanoid, loft, smoothRings } from './rig.js';
import { LOOK } from './content.js';
import { CLASSES } from './classes.js';
import { rng } from './util.js';

const PI = Math.PI;
const mixc = (a, b, t) => { const x = rgb(a), y = rgb(b); return [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]; };
const mulc = (a, k) => rgb(a).map(v => Math.min(1, v * k));
// Keep pale fabrics out of the clipping range.
const tame = c => { const v = rgb(c), l = Math.max(...v); return mulc(v, 0.85 - Math.max(0, l - 0.6) * 0.6); };
const M = {
  cloth: (m, c, r = 0.92) => m.mat(MAT.cloth, tame(c), { r, s: 1.6, b: 0.8 }),
  leather: (m, c, r = 0.6) => m.mat(MAT.leather, mulc(c, 0.85), { r, s: 2.5, b: 0.6 }),
  metal: (m, c, r = 0.38) => m.mat(MAT.metal, c, { r, m: 1, s: 2.5, b: 0.5 }),
  rust: (m, c = '#a89888') => m.mat(MAT.rust, c, { r: 0.6, m: 0.6, s: 2.5 }),
  paint: (m, c, r = 0.45, k = 0.2) => m.mat(MAT.grime, c, { r, m: k, s: 2.5, b: 0.4 }),
  skin: (m, c) => m.mat(MAT.skin, mulc(c, 0.85), { r: 0.55 }),
  flat: (m, c, r = 0.5, k = 0) => m.mat(MAT.flat, c, { r, m: k }),
  glow: (m, c, e = 4) => m.mat(MAT.glow, c, { e, r: 0.3 }),
  hair: (m, c) => m.mat(MAT.hair, c, { r: 0.55, s: 3 }),
  wood: (m, c = '#a07850') => m.mat(MAT.wood, c, { s: 3, r: 0.6 }),
  card: (m, c = '#a8845a') => m.mat(MAT.grime, c, { r: 0.95, s: 3 }),
};
const GOLD = '#e0aa48';
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const add3 = (a, x, y, z) => [a[0] + x, a[1] + y, a[2] + z];

// ---------------------------------------------------------------- body
// d: description of proportions and clothing.
function body(m, d) {
  const sk = d.sk, J = sk.J, h = sk.h, Y = sk.Y, Q = d.q || 1, seg = Q > 0.6 ? 14 : 10, ls = Q > 0.6 ? 10 : 7, sm = Q > 0.6 ? 2 : 1;
  const g = d.girth || 1, belly = d.belly || 0, chestW = d.chest || 1, fem = d.fem || 0;
  const w = sk.w;
  // torso profile: [y, rx, rz, front, back]
  const prof = [
    [0.84, 0.07, 0.06], [0.88, 0.155, 0.11], [0.96, 0.172 + fem * 0.015, 0.122], [1.06, 0.158 - fem * 0.022 + belly * 0.05, 0.112 + belly * 0.05, 0.118 + belly * 0.13],
    [1.16, 0.162 - fem * 0.018 + belly * 0.04, 0.115 + belly * 0.04, 0.122 + belly * 0.11], [1.27, 0.188 * chestW, 0.128, 0.142 + fem * 0.03 + belly * 0.04],
    [1.36, 0.205 * chestW, 0.132, 0.148 + fem * 0.02], [1.43, 0.2 * chestW, 0.115], [1.48, 0.13, 0.088], [1.515, 0.065, 0.065],
  ].map(([y, rx, rz, rf, rb]) => ({ y, rx: rx * g * (0.6 + 0.4 * w) * h, rz: rz * g * h, rf: (rf ?? rz) * g * h, rb: (rb ?? rz) * g * h }));
  const torsoAt = y => { let i = 0; while (i < prof.length - 2 && prof[i + 1].y < y) i++; const a = prof[i], b = prof[i + 1], t = Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y))); const o = {}; for (const k of ['rx', 'rz', 'rf', 'rb']) o[k] = a[k] + (b[k] - a[k]) * t; return o; };
  const tb = y => (y < 1.0 ? { b: B.hips } : y < 1.1 ? { b: B.hips, b2: B.spine, w: 1 - (y - 1.0) / 0.1 } : y < 1.18 ? { b: B.spine } : y < 1.3 ? { b: B.spine, b2: B.chest, w: 1 - (y - 1.18) / 0.12 } : { b: B.chest });
  d.torsoAt = torsoAt; d.front = (y, x = 0) => { const t = torsoAt(y); return t.rf * Math.sqrt(Math.max(0, 1 - (x / t.rx) ** 2)); };
  const shell = (y0, y1, inf, o = {}) => {
    const ys = [y0, ...prof.map(p => p.y).filter(y => y > y0 + 0.02 && y < y1 - 0.02), y1];
    const rings = ys.map((y, i) => { const t = torsoAt(y), k = typeof inf === 'function' ? inf(y, i / (ys.length - 1)) : inf; return { p: [0, Y(y), 0], rx: t.rx + k, rz: t.rz + k, rf: t.rf + k, rb: t.rb + k, ...tb(y) }; });
    if (o.capTop) rings.push({ ...rings[rings.length - 1], rx: 0, rz: 0, rf: 0, rb: 0, p: [0, Y(y1) + 0.01, 0] });
    if (o.capBot) rings.unshift({ ...rings[0], rx: 0, rz: 0, rf: 0, rb: 0 });
    loft(m, smoothRings(rings, sm), o.seg || seg, { axis: [0, 1, 0], sq: 0.85, ...o });
  };
  d.shell = shell;
  const tbAt = (x, y, z) => { const t = tb((y - sk.hipY) / h + 0.95); return [t.b, t.b2 ?? t.b, t.w ?? 1]; };
  d.tbind = () => { m.skinFn = tbAt; };

  // legs
  const legR = (d.legR || 1) * 1.14 * g ** 0.7 * h;
  for (const s of [1, -1]) {
    const i = s > 0 ? B.thighL : B.thighR, A = J[i], K = J[i + 1], F = J[i + 2];
    const lr = (t, r, extra = {}) => { const p = t < 0.5 ? lerp3(A, K, t * 2) : lerp3(K, F, (t - 0.5) * 2); const bw = t < 0.42 ? { b: i } : t < 0.58 ? { b: i, b2: i + 1, w: 1 - (t - 0.42) / 0.16 } : { b: i + 1 }; return { p, rx: r * legR, rz: r * legR * 1.08, ...bw, ...extra }; };
    (d.pants || d.skinM)(m);
    const baggy = d.baggy || 1;
    const cut = d.shorts ? 0.4 : 0.93;
    let rings = [lr(-0.08, 0.07, { b: i, b2: B.hips, w: 0.5 }), lr(0.02, 0.098, { b: i, b2: B.hips, w: 0.75 }), lr(0.2, 0.09 * baggy), lr(0.4, 0.07 * baggy)];
    if (!d.shorts) rings.push(lr(0.5, 0.062 * baggy), lr(0.62, 0.064 * baggy, { rb: 0.075 * legR * baggy }), lr(0.8, 0.05 * baggy), lr(cut, 0.047 * baggy * (d.flare || 1)));
    else rings[3] = lr(0.36, 0.085);
    loft(m, smoothRings(rings, sm), ls, { fn: d.pants && Q > 0.6 ? (a, t) => 1 + 0.035 * Math.sin(t * 22 + a * 2 + s) * (t > 0.4 ? 1 : 0.3) : null, shade: (a, t) => (0.72 + 0.28 * Math.min(1, t * 4)) * (Math.cos(a) * s < -0.3 ? 0.8 : 1) });
    if (d.shorts) { d.skinM(m); loft(m, smoothRings([lr(0.3, 0.068), lr(0.5, 0.055), lr(0.62, 0.058, { rb: 0.07 * legR }), lr(0.93, 0.04)], sm), ls); }
    // boot
    (d.boots || d.skinM)(m);
    const bt = d.bootH ?? 0.7, bR = (d.bootR || 1) * 1.12, br = bR * legR;
    if (d.boots) loft(m, [lr(bt + 0.01, 0.05), lr(bt, 0.066 * bR), lr(bt + 0.05, 0.066 * bR), lr(bt + 0.06, 0.06 * bR), lr(0.97, 0.056 * bR), { p: add3(F, 0, -0.03, 0), rx: 0.055 * br, rz: 0.06 * br, b: i + 1, b2: i + 2, w: 0.5 }], ls);
    m.bind(i + 2);
    const fl = 0.3 * h * (d.footL || 1), fw = 0.056 * br;
    loft(m, smoothRings([{ p: [F[0], 0.05 * h, F[2] - 0.08 * h], rx: 0.01, rz: 0.01 }, { p: [F[0], 0.055 * h, F[2] - 0.065 * h], rx: fw * 0.85, rz: 0.05 * h }, { p: [F[0], 0.06 * h, F[2]], rx: fw, rz: 0.06 * h }, { p: [F[0], 0.042 * h, F[2] + fl * 0.4], rx: fw * 1.08, rz: 0.042 * h }, { p: [F[0], 0.035 * h, F[2] + fl * 0.68], rx: fw * 0.9, rz: 0.032 * h }, { p: [F[0], 0.03 * h, F[2] + fl * 0.76], rx: 0, rz: 0 }], 1), ls, { sq: 0.7 });
    if (d.boots && Q > 0.6) { M.flat(m, '#1a1614', 0.8); m.box(F[0], 0, F[2] + fl * 0.24, fw * 2.05, 0.025 * h, fl * 1.02, 0.008); }
    d.legX?.(m, s, i, lr);
  }
  // pelvis + torso
  (d.pants || d.skinM)(m); shell(0.84, 1.04, 0.004, { capBot: true });
  (d.top || d.skinM)(m); shell(d.topFrom ?? 0.98, 1.515, d.topInf ?? 0.012, { fn: d.top && Q > 0.6 ? (a, t) => 1 + 0.018 * Math.sin(a * 7 + t * 9) : null, shade: (a, t) => 0.78 + 0.22 * Math.min(1, t * 2.5) - (Math.abs(Math.cos(a)) > 0.8 && t > 0.4 && t < 0.8 ? 0.15 : 0) });

  // arms
  const armR = (d.armR || 1) * 1.2 * g ** 0.8 * h;
  for (const s of [1, -1]) {
    const i = s > 0 ? B.armL : B.armR, A = J[i], E = J[i + 1], W = J[i + 2];
    const ar = (t, r, extra = {}) => { const p = t < 0.5 ? lerp3(A, E, t * 2) : lerp3(E, W, (t - 0.5) * 2); const bw = t < 0.08 ? { b: i, b2: B.chest, w: 0.6 + t * 5 * 0.8 } : t < 0.42 ? { b: i } : t < 0.58 ? { b: i, b2: i + 1, w: 1 - (t - 0.42) / 0.16 } : { b: i + 1 }; if (bw.w > 1) bw.w = 1; return { p, rx: r * armR, rz: r * armR * 1.05, ...bw, ...extra }; };
    const sl = d.top ? d.sleeve ?? 0.95 : 0, puff = d.puff || 1.12;
    const full = [[-0.1, 0.03], [-0.04, 0.058], [0.08, 0.062], [0.28, 0.052], [0.5, 0.043], [0.64, 0.046], [0.85, 0.036], [1.0, 0.031]];
    const rAt = t => { let k = 0; while (k < full.length - 2 && full[k + 1][0] < t) k++; const a = full[k], b = full[k + 1]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))); };
    if (sl < 0.95) { d.skinM(m); const ts = [Math.max(-0.1, sl - 0.05), ...full.map(f => f[0]).filter(t => t > sl)]; loft(m, smoothRings(ts.map(t => ar(t, rAt(t) * (d.muscle && t > 0.1 && t < 0.4 ? 1.2 : 1))), sm), ls); }
    if (sl > 0) { (d.sleeveM || d.top)(m); const ts = [...full.map(f => f[0]).filter(t => t < sl - 0.03), sl]; loft(m, [{ ...ar(-0.12, 0), rx: 0, rz: 0 }, ...smoothRings(ts.map(t => ar(t, rAt(t) * puff + 0.004)), sm)], ls, { fn: Q > 0.6 ? (a, t) => 1 + 0.04 * Math.sin(t * 20 + a * 3) * (t > 0.35 && t < 0.75 ? 1 : 0.2) : null, shade: a => (Math.cos(a) * s < -0.3 ? 0.75 : 1) });
      if (Q > 0.6 && sl > 0.3) { const c0 = m.c; m.c = c0.map(v => v * 0.7); loft(m, [ar(sl - 0.07, rAt(sl - 0.07) * puff + 0.012), ar(sl, rAt(sl) * puff + 0.012), ar(sl + 0.005, rAt(sl) * 0.9)], ls); } }
    // hand
    (d.gloves || d.skinM)(m); m.bind(i + 2);
    const hs = h * 1.3 * (d.handS || 1) * g ** 0.5;
    loft(m, [{ p: add3(W, 0, 0.01, 0), rx: 0.026 * hs, rz: 0.03 * hs }, { p: add3(W, 0, -0.04 * hs, 0.005), rx: 0.026 * hs, rz: 0.046 * hs }, { p: add3(W, 0, -0.09 * hs, 0.01), rx: 0.027 * hs, rz: 0.047 * hs }, { p: add3(W, -s * 0.012 * hs, -0.135 * hs, 0.012), rx: 0.022 * hs, rz: 0.04 * hs }, { p: add3(W, -s * 0.02 * hs, -0.16 * hs, 0.012), rx: 0.004, rz: 0.01 }], 8);
    m.tube([add3(W, -s * 0.01, -0.04 * hs, 0.035 * hs), add3(W, -s * 0.025 * hs, -0.08 * hs, 0.062 * hs), add3(W, -s * 0.03 * hs, -0.105 * hs, 0.06 * hs)], [0.016 * hs, 0.014 * hs, 0.008 * hs], 5);
    if (d.gloves && Q > 0.6) loft(m, [ar(0.86, 0.045), ar(1.0, 0.04)], ls);
    d.armX?.(m, s, i, ar);
  }
  // neck + head
  if (!d.noHead) head(m, d);
  d.extra?.(m, d);
  m.skinFn = null;
  return d;
}

function head(m, d) {
  const sk = d.sk, h = sk.h * (d.headS || 1) * 1.12, N = sk.J[B.head], Q = d.q || 1;
  const c = [0, N[1] + 0.13 * h, N[2] + 0.015]; d.hc = c; d.hs = h;
  d.skinM(m);
  loft(m, [{ p: add3(N, 0, -0.07, -0.01), rx: 0.07 * sk.h * (d.neck || 1), rz: 0.068 * sk.h, b: B.chest }, { p: add3(N, 0, 0.0, 0), rx: 0.058 * sk.h * (d.neck || 1), rz: 0.06 * sk.h, b: B.head, b2: B.chest, w: 0.5 }, { p: add3(N, 0, 0.08, 0.01), rx: 0.05 * sk.h * (d.neck || 1), rz: 0.055 * sk.h, b: B.head }], 8);
  m.bind(B.head);
  if (d.helmet) return d.helmet(m, c, h);
  const jaw = d.jaw || 1;
  // skull: rings bottom (chin) to crown
  const R = [[-0.125, 0.0, 0, 0, 0.06], [-0.118, 0.035, 0.04, 0.03, 0.055], [-0.095, 0.058 * jaw, 0.06, 0.06, 0.035], [-0.06, 0.07 * jaw, 0.082, 0.075, 0.02], [-0.02, 0.076, 0.094, 0.092, 0.008], [0.02, 0.079, 0.096, 0.1, 0.0], [0.055, 0.078, 0.092, 0.1, -0.004], [0.09, 0.066, 0.075, 0.085, -0.008], [0.115, 0.04, 0.045, 0.05, -0.01], [0.125, 0, 0, 0, -0.01]];
  const rings = R.map(([y, rx, rf, rb, dz]) => ({ p: [c[0], c[1] + y * h, c[2] + dz * h], rx: rx * h, rz: rf * h, rf: rf * h, rb: rb * h }));
  d.skull = (inf, from = 0, to = 9, o = {}) => loft(m, smoothRings(rings.slice(from, to + 1).map(r => (r.rx ? { ...r, rx: r.rx + inf, rz: r.rz + inf, rf: r.rf + inf, rb: r.rb + inf } : { ...r, p: add3(r.p, 0, inf, 0) })), 2), Q > 0.6 ? 16 : 10, { axis: [0, 1, 0], ...o });
  d.skull(0, 0, 9, { fn: (a, t) => { const f = Math.cos(a - PI / 2); return f > 0.6 && t > 0.5 && t < 0.62 ? 0.97 : 1; } });
  const fz = c[2] + 0.098 * h;
  // nose, ears, brow, eyes, mouth
  loft(m, [{ p: [0, c[1] + 0.02 * h, fz - 0.012 * h], rx: 0.01 * h, rz: 0.01 * h }, { p: [0, c[1] - 0.025 * h, fz + 0.012 * h], rx: 0.016 * h, rz: 0.016 * h }, { p: [0, c[1] - 0.036 * h, fz + 0.004 * h], rx: 0.014 * h, rz: 0.01 * h }], 6);
  for (const s of [1, -1]) {
    d.skinM(m); m.sphere(s * 0.078 * h, c[1] - 0.005, c[2] - 0.005, 0.012 * h, 0.028 * h, 0.018 * h, 6, 4);
    if (d.eyes) M.glow(m, d.eyes, 6); else M.flat(m, '#1c1410', 0.2);
    if (!d.eyes && Q > 0.6) { M.flat(m, mulc(d.skinC || '#a07060', 0.5), 0.7); m.sphere(s * 0.032 * h, c[1] + 0.012 * h, fz - 0.016 * h, 0.02 * h, 0.012 * h, 0.01 * h, 6, 4); M.flat(m, '#b8b0a8', 0.3); m.sphere(s * 0.032 * h, c[1] + 0.012 * h, fz - 0.011 * h, 0.012 * h, 0.0065 * h, 0.008 * h, 6, 4); M.flat(m, '#140e0a', 0.2); }
    m.sphere(s * 0.032 * h, c[1] + 0.012 * h, fz - (d.eyes ? 0.012 : 0.006) * h, (d.eyes ? 0.014 : 0.0065) * h, (d.eyes ? 0.009 : 0.0065) * h, 0.006 * h, 6, 4);
    if (Q > 0.6) { M.flat(m, mulc(d.hairC || '#2a1c14', 0.8), 0.8); m.push().at(s * 0.033 * h, c[1] + 0.034 * h, fz - 0.006 * h, s * 0.25, 0, s * (d.angry ? 0.35 : -0.08)); m.box(0, -0.005, 0, 0.036 * h, 0.011 * h, 0.014 * h); m.pop(); }
  }
  if (Q > 0.6) { M.flat(m, mulc(d.skinC || '#a07060', 0.55), 0.6); m.box(0, c[1] - 0.066 * h, c[2] + 0.098 * h, 0.042 * h, 0.009 * h, 0.012 * h); }
}

// ---------------------------------------------------------------- hair, hats, faces
// Scalp shell. `line(a)` gives the hairline elevation; a=PI/2 is the face.
function scalp(m, d, inf, o = {}) {
  const h = d.hs, C = d.hc, front = o.front ?? 0.42, backE = o.back ?? -0.55, sideE = o.side ?? 0.05, seg = (d.q || 1) > 0.6 ? 18 : 10;
  const f = (u, v) => {
    const a = u * PI * 2, fr = Math.sin(a);
    const e0 = fr > 0 ? sideE + (front - sideE) * fr ** 0.7 : sideE + (backE - sideE) * (-fr) ** 0.8;
    const e = e0 + (PI / 2 - e0) * v, ce = Math.cos(e), k = 1 + (o.wave ?? 0.03) * Math.sin(a * 9 + v * 5) * (1 - v);
    const th = inf * (0.35 + 0.65 * Math.min(1, v * 4)) + (o.vol ? o.vol(a, v) : 0);
    const rx = 0.08 * h + th, ry = 0.118 * h + th, rz = (fr > 0 ? 0.1 : 0.104) * h + th;
    return [C[0] + Math.cos(a) * ce * rx * k, C[1] + 0.012 * h + Math.sin(e) * ry, C[2] - 0.004 + fr * ce * rz * k, 0.75 + 0.25 * v];
  };
  m.patch(seg, 6, f, { wrap: true, flip: true, su: 0.6, sv: 0.2 });
}
function hair(m, d, style, c) {
  const h = d.hs, C = d.hc; if (!style) return;
  m.bind(B.head); M.hair(m, c);
  const cap = (inf = 0.012, o) => scalp(m, d, inf * h, o);
  const back = (inf, len, wd = 1) => loft(m, smoothRings([{ p: add3(C, 0, 0.06 * h, -0.01), rx: 0.085 * h + inf, rz: 0.1 * h }, { p: add3(C, 0, -0.04 * h, -0.03 * h), rx: 0.088 * h * wd + inf, rz: 0.09 * h }, { p: add3(C, 0, -len * h, -0.06 * h), rx: 0.09 * h * wd + inf, rz: 0.05 * h, b: B.head, b2: B.chest, w: len > 0.2 ? 0.5 : 1 }, { p: add3(C, 0, -len * h - 0.03, -0.06 * h), rx: 0.02, rz: 0.01, b: B.head, b2: B.chest, w: len > 0.2 ? 0.5 : 1 }], 2), 12, { a0: -PI * 0.08, arc: PI * 1.16, axis: [0, -1, 0], fn: a => 1 + 0.06 * Math.sin(a * 11) });
  switch (style) {
    case 1: cap(0.008, { wave: 0.01 }); break;
    case 2: cap(0.02, { front: 0.3, side: -0.25, back: -0.8, wave: 0.07 }); back(0.012, 0.13, 1.1);
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2 + 0.2, fr = Math.sin(a), L = fr > 0.5 ? 0.035 : -0.06 - (i % 3) * 0.02; m.tube(spline([add3(C, Math.cos(a) * 0.04 * h, 0.125 * h, fr * 0.05 * h), add3(C, Math.cos(a) * 0.098 * h, 0.085 * h, fr * 0.118 * h), add3(C, Math.cos(a + 0.2) * 0.108 * h, L * h, Math.sin(a + 0.2) * 0.125 * h)], 2), [0.02 * h, 0.026 * h, 0.004], 5, { flat: 0.6 }); } break;
    case 3: cap(0.016, { side: -0.2 }); back(0.016, 0.3, 1.15); for (const s of [1, -1]) m.tube(spline([add3(C, s * 0.07 * h, 0.08 * h, 0.04 * h), add3(C, s * 0.098 * h, -0.02 * h, 0.03 * h), add3(C, s * 0.1 * h, -0.17 * h, 0.0)], 2), [0.02 * h, 0.028 * h, 0.006], 6); break;
    case 4: cap(0.012); m.sphere(0, C[1] + 0.1 * h, C[2] - 0.09 * h, 0.05 * h, 0.048 * h, 0.05 * h, 10, 6); break;
    case 5: for (let i = 0; i < 11; i++) { const a = -0.95 + i * 0.27, y = Math.cos(a), z = -Math.sin(a), L = 0.2 - Math.abs(i - 4) * 0.008; m.tube([add3(C, 0, 0.015 + y * 0.1 * h, z * 0.09 * h), add3(C, 0, 0.015 + y * L * h, z * L * 0.9 * h - 0.02)], [0.034 * h, 0.003], 5, { flat: 0.45, up: [1, 0, 0] }); } break;
    case 6: cap(0.02, { front: 0.45, side: -0.1, back: -0.6, wave: 0.05, vol: (a, v) => 0.05 * h * Math.sin(Math.min(1, v * 1.2 + 0.2) * PI * 0.6) * (Math.sin(a) > 0 ? 1 - Math.sin(a) * 0.6 * (1 - v * 0.7) : 1.1) }); break;
    case 7: cap(0.012); m.tube(spline([add3(C, 0, 0.05 * h, -0.09 * h), add3(C, 0, 0.03 * h, -0.17 * h), add3(C, 0, -0.1 * h, -0.18 * h), add3(C, 0, -0.22 * h, -0.14 * h)], 3), [0.03 * h, 0.04 * h, 0.03 * h, 0.008], 7); break;
  }
}
function beard(m, d, style, c) {
  if (!style) return; const h = d.hs, C = d.hc; m.bind(B.head);
  if (style === 1) { M.flat(m, mixc(d.skinC, c, 0.45), 0.8); d.skull(0.003, 1, 3, { a0: -0.1, arc: PI + 0.2 }); return; }
  M.hair(m, c);
  m.tube([add3(C, -0.035 * h, -0.058 * h, 0.094 * h), add3(C, 0, -0.046 * h, 0.112 * h), add3(C, 0.035 * h, -0.058 * h, 0.094 * h)], [0.006, 0.013 * h, 0.006], 5);
  if (style >= 3) {
    d.skull(0.012, 1, 4, { a0: -0.15, arc: PI + 0.3, fn: (a, t) => (t > 0.6 && Math.cos(a - PI / 2) > 0.8 ? 0.9 : 1.02) });
    const L = style === 4 ? 0.36 : 0.17;
    loft(m, smoothRings([{ p: add3(C, 0, -0.07 * h, 0.06 * h), rx: 0.07 * h, rz: 0.045 * h }, { p: add3(C, 0, -0.13 * h, 0.075 * h), rx: 0.06 * h, rz: 0.04 * h }, { p: add3(C, 0, -L * h - 0.02, 0.09 * h + (style === 4 ? 0.05 : 0)), rx: 0.008, rz: 0.008, b: B.head, b2: B.chest, w: style === 4 ? 0.4 : 1 }], 2), 9, { fn: a => 1 + 0.1 * Math.sin(a * 7) });
  }
}
function hat(m, d, k, c, trim) {
  if (!k) return; const h = d.hs, C = d.hc; m.bind(B.head);
  m.push().at(C[0], C[1], C[2], 0, 0, 0, h);
  switch (k) {
    case 1: M.cloth(m, trim); m.push().at(0, 0.035, -0.01, 0, -0.22); m.lathe(0, 0, 0, [[0.09, 0], [0.094, 0.04], [0.088, 0.09], [0.066, 0.135], [0.03, 0.158], [0, 0.162]], 28, { sz: 1.17, fn: a => 1 + 0.02 * Math.sin(a * 14) }); M.cloth(m, mulc(trim, 0.7)); m.lathe(0, -0.005, 0, [[0.09, 0], [0.099, 0.004], [0.1, 0.04], [0.092, 0.046]], 20, { sz: 1.17 }); m.pop(); break;
    case 2: M.cloth(m, '#4a3c30'); m.push().at(0, 0.07, 0, 0, 0.12); m.lathe(0, 0, 0, [[0.09, 0.0], [0.17, -0.012], [0.175, 0.0], [0.095, 0.012], [0.088, 0.09], [0.05, 0.115], [0, 0.1]], 16, { sz: 1.15 }); m.lathe(0, 0, 0, [[0.09, -0.006], [0.172, -0.016]], 16, { sz: 1.15 }); M.cloth(m, trim); m.lathe(0, 0.012, 0, [[0.097, 0], [0.095, 0.025]], 16, { sz: 1.15 }); m.pop(); break;
    case 3: M.metal(m, '#9aa0a6', 0.4); m.lathe(0, -0.02, 0, [[0.125, 0], [0.13, 0.01], [0.105, 0.2], [0.1, 0.21], [0, 0.21]], 16); M.flat(m, '#0a0a0a', 0.9); m.box(0, 0.022, 0.118, 0.15, 0.028, 0.02); M.paint(m, trim); m.lathe(0, 0.1, 0, [[0.119, 0], [0.115, 0.04]], 16); m.torus(0, 0.005, 0, 0.128, 0.008, 16, 4); break;
    case 4: M.paint(m, '#e8b820', 0.35, 0); m.lathe(0, 0.05, 0, [[0.1, 0], [0.104, 0.03], [0.09, 0.08], [0.05, 0.115], [0, 0.122]], 16, { sz: 1.15 }); m.lathe(0, 0.045, 0.03, [[0.15, 0], [0.15, 0.012], [0.09, 0.015]], 16, { sz: 1.15, a0: -0.2, arc: PI + 0.4 }); m.box(0, 0.1, 0, 0.03, 0.075, 0.2, 0.01); break;
    case 5: M.leather(m, '#3a2a20'); m.lathe(0, 0.045, -0.005, [[0.09, 0], [0.09, 0.03]], 14, { sz: 1.18 }); for (const s of [1, -1]) { m.push().at(s * 0.04, 0.065, 0.1, s * 0.3, PI / 2 - 0.3); M.metal(m, '#b08a48', 0.35); m.cyl(0, -0.01, 0, 0.034, 0.04, 10); M.glow(m, '#80ff90', 1.5); m.disc(0, 0.032, 0, 0.026, 10); m.pop(); } break;
    case 6: m.push().at(0, 0.07, 0, 0, -0.1, 0.12); M.flat(m, '#e85a18', 0.5); m.box(0, 0, 0, 0.27, 0.025, 0.27, 0.01); m.lathe(0, 0.02, 0, [[0.1, 0], [0.02, 0.36], [0, 0.36]], 14); M.flat(m, '#eeeeee', 0.3); m.lathe(0, 0.14, 0, [[0.075, 0], [0.058, 0.075]], 14); m.pop(); break;
    case 7: M.metal(m, GOLD, 0.28); m.lathe(0, 0.07, 0, [[0.092, 0], [0.1, 0.06], [0.094, 0.06]], 16, { sz: 1.12 }); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; m.lathe(Math.cos(a) * 0.097, 0.125, Math.sin(a) * 0.108, [[0.022, 0], [0, 0.07]], 4); } M.glow(m, '#ff2040', 3); m.sphere(0, 0.1, 0.112, 0.016, 0.02, 0.01, 6); break;
    case 8: M.cloth(m, '#1e1c20', 0.6); m.push().at(0, 0.08, 0, 0, 0.05, -0.06); m.cyl(0, 0, 0, 0.16, 0.012, 18, 0.16, 2); m.cyl(0, 0.01, 0, 0.092, 0.19, 16, 0.1); M.cloth(m, trim); m.cyl(0, 0.015, 0, 0.096, 0.035, 16, 0.097, false); m.pop(); break;
    case 9: M.flat(m, '#222226', 0.4); m.push().at(0, 0.0, 0, 0, -PI / 2); m.torus(0, 0, 0, 0.112, 0.012, 12, 5, PI); m.pop(); for (const s of [1, -1]) { m.push().at(s * 0.095, 0, 0, 0, 0, PI / 2); M.paint(m, trim, 0.35); m.cyl(0, -0.02, 0, 0.045, 0.04, 12, 0.045, 2); m.pop(); } break;
  }
  m.pop();
}
function facewear(m, d, k, trim) {
  if (!k) return; const h = d.hs, C = d.hc; m.bind(B.head);
  if (k === 2) { M.cloth(m, trim); loft(m, smoothRings([{ p: add3(C, 0, -0.16 * h, 0.05 * h), rx: 0.03 * h, rz: 0.03 * h }, { p: add3(C, 0, -0.1 * h, 0.03 * h), rx: 0.075 * h, rz: 0.085 * h }, { p: add3(C, 0, -0.03 * h, 0.012 * h), rx: 0.086 * h, rz: 0.108 * h }, { p: add3(C, 0, -0.005 * h, 0.01 * h), rx: 0.083 * h, rz: 0.112 * h }], 2), 12, { axis: [0, 1, 0] }); return; }
  m.push().at(C[0], C[1], C[2], 0, 0, 0, h);
  if (k === 1) { M.flat(m, '#3a3c40', 0.6); m.sphere(0, -0.05, 0.085, 0.055, 0.055, 0.05, 10); for (const s of [1, -1]) { m.push().at(s * 0.05, -0.07, 0.1, s * 0.8, PI / 2); M.paint(m, '#8a8a80'); m.cyl(0, 0, 0, 0.03, 0.035, 10); m.pop(); } M.leather(m, '#222222'); m.lathe(0, -0.04, 0, [[0.084, 0], [0.084, 0.015]], 12, { sz: 1.2 }); }
  if (k === 3) { M.flat(m, '#08080a', 0.1, 0.5); for (const s of [1, -1]) m.rbox(s * 0.034, 0.012, 0.1, 0.056, 0.034, 0.012, 0.005); m.box(0, 0.02, 0.1, 0.16, 0.008, 0.01); for (const s of [1, -1]) m.box(s * 0.08, 0.018, 0.05, 0.006, 0.008, 0.1); }
  if (k === 4) { M.leather(m, '#151515'); m.rbox(0.033, 0.012, 0.098, 0.045, 0.04, 0.014, 0.006); m.push().at(0, 0.03, 0, 0, 0, -0.3); m.lathe(0, 0, 0, [[0.086, 0], [0.086, 0.01]], 14, { sz: 1.2 }); m.pop(); }
  if (k === 5) { M.metal(m, GOLD, 0.25); m.push().at(-0.033, 0.012, 0.104, 0, PI / 2); m.torus(0, 0, 0, 0.022, 0.004, 12, 4); m.pop(); m.rod([-0.05, 0, 0.1], [-0.07, -0.15, 0.08], 0.003, 3); }
  m.pop();
}

// ---------------------------------------------------------------- garments
function skirt(m, d, len, o = {}) {
  if (o.mat) o.mat(m);
  // coat tails from the waist down, split at the front, driven partly by the legs
  const sk = d.sk, Y = sk.Y, t = d.torsoAt(1.04), h = sk.h, open = o.open ?? 0.35, flare = o.flare || 1.35, inf = o.inf ?? 0.03;
  const n = 6, rings = [];
  for (let i = 0; i <= n; i++) { const u = i / n, y = Y(1.06) - u * len * h, f = 1 + (flare - 1) * u ** 0.8; rings.push({ p: [0, y, -0.01 * u], rx: (t.rx + inf + 0.02 * Math.min(1, u * 4)) * f, rz: (t.rz + inf + 0.02) * f * (1 + u * 0.1), rf: (t.rf + inf) * f }); }
  const seed = o.seed || 1;
  const skin = (p, u) => { const leg = p[0] > 0 ? B.thighL : B.thighR, front = p[2] > 0 ? 0.75 : 0.35, k = Math.min(1, u * 1.6) * front * Math.min(1, Math.abs(p[0]) / 0.08 + 0.3); return u < 0.05 ? [B.hips, B.hips, 1] : p[2] < -0.05 && Math.abs(p[0]) < 0.12 ? [B.tail, B.hips, Math.min(1, u * 1.5)] : [leg, B.hips, k]; };
  const fn = (a, u) => 1 + (0.05 * Math.sin(a * 9 + seed) + 0.03 * Math.sin(a * 17)) * u;
  const lift = o.rags ? (a, u) => (u > 0.95 ? (Math.sin(a * 23 + seed) * 0.5 + Math.sin(a * 7) * 0.5) * o.rags : 0) : null;
  const up = rings.slice().reverse();
  const o2 = { a0: o.arc ? PI / 2 - o.arc / 2 : PI / 2 + open, arc: o.arc || PI * 2 - open * 2, axis: [0, 1, 0], sq: 0.9, fn: (a, u) => fn(a, 1 - u), skin: (p, u) => skin(p, 1 - u), lift: lift && ((a, u) => lift(a, 1 - u)) };
  loft(m, up, 18, o2); loft(m, up, 18, { ...o2, flip: true, shade: () => 0.45 });
}
function belt(m, d, y = 1.03, c = '#3a2a1c', inf = 0.03) {
  M.leather(m, c); d.shell(y - 0.025, y + 0.025, inf);
  m.bind(B.hips); M.metal(m, '#b0a080', 0.4); m.box(0, d.sk.Y(y) - 0.03, d.front(y) + inf, 0.06, 0.06, 0.02);
}
function collar(m, d, matf, hgt = 0.08, inf = 0.03) {
  const Y = d.sk.Y; matf(m); m.bind(B.chest);
  const r = [{ p: [0, Y(1.44), -0.01], rx: 0.13 * d.sk.h, rz: 0.11 * d.sk.h }, { p: [0, Y(1.5), -0.015], rx: 0.095 * d.sk.h + inf * 0.3, rz: 0.09 * d.sk.h }, { p: [0, Y(1.5 + hgt), -0.025], rx: 0.105 * d.sk.h + inf, rz: 0.1 * d.sk.h + inf * 0.5 }];
  loft(m, r, 12, { a0: PI / 2 + 0.6, arc: PI * 2 - 1.2, axis: [0, 1, 0] }); loft(m, r, 12, { a0: PI / 2 + 0.6, arc: PI * 2 - 1.2, axis: [0, 1, 0], flip: true, shade: () => 0.5 });
}
function scarf(m, d, c) {
  const Y = d.sk.Y, h = d.sk.h; M.cloth(m, c); m.bind(B.chest);
  m.push().at(0, Y(1.5), 0.005, 0, 0.12); m.torus(0, 0, 0, 0.085 * h, 0.04 * h, 14, 7); m.torus(0, 0.035, -0.01, 0.078 * h, 0.03 * h, 12, 6); m.pop();
  d.tbind(); loft(m, smoothRings([{ p: [0.05, Y(1.47), 0.1 * h], rx: 0.04, rz: 0.015 }, { p: [0.07, Y(1.36), d.front(1.36, 0.07) + 0.04], rx: 0.042, rz: 0.014 }, { p: [0.08, Y(1.2), d.front(1.2, 0.08) + 0.045], rx: 0.045, rz: 0.012 }], 2), 6, { axis: [0, -1, 0] });
  m.skinFn = null;
}
function pauldron(m, d, s, matf, size = 1, layers = 2) {
  const i = s > 0 ? B.armL : B.armR, A = d.sk.J[i], k = size * d.sk.h * (d.armR || 1) ** 0.6;
  m.bind(i, B.chest, 0.7); matf(m);
  for (let l = 0; l < layers; l++) { m.push().at(A[0] + s * (0.015 + l * 0.03) * k, A[1] + (0.035 - l * 0.055) * k, A[2], 0, 0, -s * (0.45 + l * 0.25)); m.lathe(0, -0.03 * k, 0, [[0.1 * k, -0.01], [0.105 * k, 0], [0.09 * k, 0.04 * k], [0.05 * k, 0.07 * k], [0, 0.078 * k]].map(([r, y]) => [r * (1 - l * 0.1), y]), 12, { sz: 1.1 }); m.pop(); }
}
function strap(m, d, c, dir = 1, inf = 0.035) {
  M.leather(m, c); d.tbind(); const Y = d.sk.Y;
  // Surface point on the superelliptic torso, pushed out along its normal.
  const at = (x, y, side, out) => {
    const t = d.torsoAt(y), rx = t.rx + inf, rz = (side > 0 ? t.rf : t.rb) + inf, q = Math.min(0.97, Math.abs(x) / rx);
    const z = rz * (1 - q ** (2 / 0.85)) ** (0.85 / 2);
    return [x * (1 + out), Y(y), side * z * (1 + out)];
  };
  for (const side of [1, -1]) {
    const f = (u, v) => { const w = (v - 0.5) * 0.055, y0 = 1.45 - u * 0.43, t = d.torsoAt(y0), x = dir * ((0.6 - u * 1.45) * t.rx + w * 0.85); return at(x, y0 - w * 0.5, side, 0.05); };
    m.patch(10, 1, f, { flip: side * dir < 0, su: 0.6, sv: 0.05 });
  }
  m.skinFn = null;
}
function pouches(m, d, n, c = '#5a4630') {
  const t = d.torsoAt(1.0); m.bind(B.hips);
  for (let i = 0; i < n; i++) { const aa = [0.15, PI - 0.15, -0.5, PI + 0.5, 0.7][i % 5]; m.push().at(Math.cos(aa) * (t.rx + 0.05), d.sk.Y(0.99), Math.sin(aa) * (t.rz + 0.06), -aa + PI / 2); M.leather(m, c); m.rbox(0, 0, 0, 0.09, 0.11, 0.055, 0.015); M.leather(m, mulc(c, 0.7)); m.rbox(0, 0.035, 0.004, 0.095, 0.045, 0.058, 0.012); m.pop(); }
}
function backpack(m, d, k, c, trim) {
  if (!k) return; const Y = d.sk.Y, z = -d.torsoAt(1.3).rb - 0.03, h = d.sk.h; m.bind(B.chest);
  if (k === 1) { M.cloth(m, '#5c5a40'); m.rbox(0, Y(1.24), z - 0.1, 0.34 * h, 0.44 * h, 0.2, 0.06, 2); M.cloth(m, '#4a4834'); m.rbox(0, Y(1.16), z - 0.21, 0.24, 0.18, 0.08, 0.03); M.cloth(m, trim); m.push().at(0, Y(1.52), z - 0.1, 0, 0, PI / 2); m.cyl(0, -0.24, 0, 0.075, 0.48, 10, 0.075, 2); M.leather(m, '#2a2018'); for (const x of [-0.14, 0.14]) m.cyl(0, x, 0, 0.079, 0.025, 10, 0.079, false); m.pop(); M.metal(m, '#999999'); m.cyl(0.19, Y(1.08), z - 0.1, 0.04, 0.09, 8); }
  if (k === 2) { // cape of patched plastic
    const cols = ['#2c4a6a', '#3a3a3a', trim, '#4a6a4a'];
    for (let i = 0; i < 4; i++) { M.flat(m, cols[i], 0.45); const x0 = -0.24 + i * 0.12; const f = (u, v) => { const x = (x0 + u * 0.125) * (0.85 + v * 0.45), y = Y(1.47) - v * (0.95 + 0.1 * Math.sin(i * 3 + u * 5)) * h; return [x, y, z - 0.03 - v * 0.14 + Math.sin(x * 28 + v * 3) * 0.03 * (0.3 + v) + x * x * 1.2]; };
      const skin = (u, v, p, mm) => (v < 0.3 ? mm.bind(B.chest) : mm.bind(B.tail, B.chest, Math.min(1, (v - 0.3) * 1.6)));
      m.patch(3, 7, f, { skin, flip: false }); m.patch(3, 7, f, { skin, flip: true }); }
  }
  if (k === 3) { M.wood(m); m.rod([0.08, Y(0.95), z - 0.06], [0.1, Y(2.0), z - 0.1], 0.018); m.push().at(0.1, Y(2.02), z - 0.1, 0, 0, 0.08); M.card(m, '#b89870'); m.rbox(0, 0, 0, 0.62, 0.36, 0.02, 0.005); M.flat(m, '#a02018', 0.9); for (let i = 0; i < 3; i++) for (const s of [1, -1]) m.box(-0.02 + (i % 2) * 0.05, 0.08 - i * 0.1, s * 0.012, 0.44 - i * 0.08, 0.045, 0.004); m.pop(); }
  if (k === 4) { m.push().at(0, Y(1.3), z - 0.09); M.paint(m, '#8a8c90', 0.4, 0.6); m.rbox(0, 0, 0, 0.5, 0.28, 0.14, 0.02); for (const s of [1, -1]) { m.push().at(s * 0.14, -0.01, -0.07, 0, -PI / 2); M.flat(m, '#151515', 0.7); m.cyl(0, 0, 0, 0.09, 0.012, 14); M.metal(m, '#aaaaaa'); m.torus(0, 0.012, 0, 0.09, 0.01, 14, 4); m.pop(); } M.glow(m, trim, 3); m.box(0, 0.07, -0.072, 0.1, 0.03, 0.01); M.metal(m, '#888888'); m.rod([-0.2, 0.14, 0], [-0.2, 0.2, 0], 0.01); m.rod([0.2, 0.14, 0], [0.2, 0.2, 0], 0.01); m.rod([-0.2, 0.2, 0], [0.2, 0.2, 0], 0.012); m.pop(); }
  if (k === 5) { M.cloth(m, '#6a4a5a'); m.rbox(0, Y(1.22), z - 0.09, 0.3, 0.36, 0.18, 0.07, 2); M.flat(m, '#f0c820', 0.35); m.sphere(0, Y(1.47), z - 0.1, 0.11, 0.085, 0.13, 12); m.sphere(0, Y(1.58), z - 0.15, 0.07, 0.07, 0.07, 10); M.flat(m, '#f07a18', 0.4); m.sphere(0, Y(1.57), z - 0.225, 0.04, 0.015, 0.04, 8); M.flat(m, '#000000', 0.2); for (const s of [1, -1]) m.sphere(s * 0.035, Y(1.6), z - 0.205, 0.012, 0.012, 0.012, 6); }
}

// ---------------------------------------------------------------- weapons (grip at origin, tip along +y)
const WEAPONS = [
  m => { M.metal(m, '#7c8084', 0.45); m.cyl(0, -0.15, 0, 0.022, 0.85, 8); m.cyl(0, 0.62, 0, 0.034, 0.1, 8, 0.034, 2); M.cloth(m, '#6a5a48'); m.cyl(0, -0.1, 0, 0.027, 0.2, 8); }, // pipe
  m => { M.rust(m); for (let i = 0; i < 3; i++) m.rod([Math.cos(i * 2.1) * 0.015, -0.15, Math.sin(i * 2.1) * 0.015], [Math.cos(i * 2.1) * 0.02, 0.75, Math.sin(i * 2.1) * 0.02], 0.014, 5); m.push().at(0, 0.74, 0, 0.5, 0.3, 0.2); m.mat(MAT.concrete, '#8a847c', { s: 3 }); m.rbox(0, 0, 0, 0.2, 0.17, 0.18, 0.04); m.rbox(0.05, 0.06, 0.03, 0.13, 0.12, 0.13, 0.03); m.pop(); M.rust(m); for (let i = 0; i < 5; i++) { const a = i * 1.26; m.rod([0, 0.74, 0], [Math.cos(a) * 0.19, 0.74 + (i % 2 ? 0.08 : -0.06), Math.sin(a) * 0.19], 0.012, 4); } M.leather(m, '#3a2a20'); m.cyl(0, -0.12, 0, 0.034, 0.24, 8); },
  m => { M.metal(m, '#c8ccd0', 0.25); m.cyl(0, -0.1, 0, 0.011, 1.0, 6); M.flat(m, '#151515'); m.cyl(0, -0.12, 0, 0.018, 0.25, 6); M.metal(m, '#404448', 0.3); m.sphere(0, 0.92, 0.05, 0.05, 0.04, 0.08, 8); },
  m => { M.metal(m, GOLD, 0.3); m.tube(spline([[0, -0.15, 0.04], [0, -0.12, 0], [0, 0.7, 0], [0, 0.8, 0.05], [0, 0.78, 0.13]], 3), 0.018, 6); },
  m => { M.metal(m, '#d0d4d8', 0.2); loft(m, [{ p: [0, 0.08, 0], rx: 0.008, rz: 0.028 }, { p: [0, 0.4, 0], rx: 0.006, rz: 0.022 }, { p: [0, 0.52, 0], rx: 0, rz: 0 }], 4); M.metal(m, GOLD, 0.3); m.box(0, 0.06, 0, 0.03, 0.025, 0.13); M.wood(m, '#603020'); m.cyl(0, -0.1, 0, 0.018, 0.16, 6); },
  m => { for (const s of [1, -1]) { M.paint(m, '#b02a20'); m.rod([0, -0.2, s * 0.07], [0, 0.5, s * 0.02], 0.018); M.metal(m, '#555a60'); m.box(0, 0.5, s * 0.025, 0.03, 0.2, 0.045, 0.01); } },
  m => { M.paint(m, '#e0a020', 0.4); m.rbox(0, 0.16, 0.06, 0.08, 0.34, 0.13, 0.02); M.flat(m, '#222222'); m.rbox(0, 0, 0, 0.05, 0.06, 0.16, 0.01); m.rbox(0, 0.2, -0.08, 0.04, 0.07, 0.24, 0.01); M.metal(m, '#888888'); m.cyl(0, 0.32, 0.07, 0.018, 0.12, 6); },
  m => { M.wood(m); m.rod([0, -0.1, 0], [0, 0.12, 0], 0.02); for (const s of [1, -1]) m.rod([0, 0.1, 0], [s * 0.08, 0.26, 0], 0.016); M.leather(m, '#802020'); m.rod([-0.08, 0.25, 0], [0, 0.2, -0.15], 0.006, 3); m.rod([0.08, 0.25, 0], [0, 0.2, -0.15], 0.006, 3); },
  m => { M.wood(m, '#b08858'); m.cyl(0, -0.75, 0, 0.02, 1.4, 6); M.hair(m, '#b89858'); for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.03 + (i % 4) * 0.022; m.tube([[Math.cos(a) * 0.02, 0.6, Math.sin(a) * 0.02], [Math.cos(a) * r, 0.75, Math.sin(a) * r * 0.6], [Math.cos(a) * r * 1.7, 0.98 + (i % 3) * 0.03, Math.sin(a) * r]], [0.02, 0.03, 0.012], 4); } M.paint(m, '#a02020'); m.cyl(0, 0.6, 0, 0.045, 0.07, 8); m.cyl(0, 0.72, 0, 0.06, 0.025, 8); M.metal(m, '#555555'); m.rod([0, 0.5, 0], [0, 0.52, 0.14], 0.008, 4); m.rod([0, 0.52, 0.14], [0, 0.46, 0.14], 0.005, 3); M.glow(m, '#ffa050', 1.8); m.sphere(0, 0.41, 0.14, 0.035, 0.045, 0.035, 8); },
  m => { M.metal(m, '#888c90'); m.cyl(0, -0.6, 0, 0.022, 1.7, 6); m.push().at(0, 1.05, 0, PI / 2); M.paint(m, '#b01818', 0.4); m.extrude(Array.from({ length: 8 }, (_, i) => [Math.cos(i * PI / 4 + PI / 8) * 0.26, Math.sin(i * PI / 4 + PI / 8) * 0.26]), 0.02); M.flat(m, '#eeeeee'); for (const s of [1, -1]) m.box(0, -0.04, s * 0.012, 0.32, 0.08, 0.004); m.pop(); },
  m => { // guitar swung by the neck
    m.push().at(0, 0, 0, 0, 0, 0, 0.8);
    M.wood(m, '#805030'); m.box(0, -0.2, 0, 0.05, 0.55, 0.03); M.flat(m, '#1a1a1a'); m.box(0, -0.36, 0, 0.08, 0.17, 0.03);
    M.paint(m, '#8a1414', 0.3, 0.2);
    const out = [[0, 0.3], [0.1, 0.3], [0.15, 0.38], [0.12, 0.48], [0.18, 0.6], [0.17, 0.72], [0.08, 0.79], [-0.08, 0.79], [-0.17, 0.72], [-0.18, 0.6], [-0.12, 0.48], [-0.15, 0.38], [-0.1, 0.3]];
    m.extrude(out, 0.07);
    M.flat(m, '#d8d0c0', 0.4); m.extrude([[0.02, 0.42], [0.1, 0.4], [0.09, 0.5], [0.13, 0.62], [0.03, 0.6]], 0.01, 0.035);
    M.metal(m, '#bbbbbb'); for (const s of [1, -1]) { m.box(0, 0.62, s * 0.04, 0.09, 0.025, 0.012); m.box(0, 0.5, s * 0.04, 0.09, 0.025, 0.012); }
    m.pop(); },
  m => { m.push().at(0, 0, 0, 0, 0, 0, 0.8); M.paint(m, '#2a5a34', 0.3, 0.3); m.lathe(0, -0.05, 0.08, [[0, 0], [0.07, 0.02], [0.075, 0.3], [0.03, 0.4], [0.03, 0.5]], 10); M.glow(m, '#ff8020', 1.6); m.cyl(0, 0.1, 0.08, 0.078, 0.07, 10, 0.078, false); M.metal(m, '#777777'); m.cyl(0, 0.42, 0.08, 0.022, 0.2, 6); M.flat(m, '#222222'); m.rbox(0, 0, 0, 0.04, 0.06, 0.14, 0.01); m.pop(); },
  m => { M.cloth(m, '#1c2030', 0.6); loft(m, [{ p: [0, 0.1, 0], rx: 0.02 }, { p: [0, 0.3, 0], rx: 0.055 }, { p: [0, 0.85, 0], rx: 0.012 }], 16, { fn: a => 1 + 0.15 * Math.sin(a * 8) }); M.metal(m, '#aaaaaa'); m.cyl(0, 0, 0, 0.008, 1.0, 5); M.wood(m); m.tube(spline([[0, 0.1, 0], [0, -0.1, 0], [0, -0.14, 0.05], [0, -0.09, 0.08]], 3), 0.016, 6); },
  m => { M.flat(m, '#e8e0d0', 0.5); m.cyl(0, -0.12, 0, 0.022, 0.3, 6); m.sphere(0, -0.13, 0, 0.035, 0.03, 0.035, 6); m.mat(MAT.leather, '#b86a60', { r: 0.3, s: 3 }); m.sphere(0, 0.42, 0, 0.13, 0.24, 0.12, 10, 7, (x, y) => 1 + y * 0.25); M.flat(m, '#c8ecff', 0.15); m.sphere(0.03, 0.5, 0.03, 0.11, 0.14, 0.1, 7, 5); },
];
const LONG = new Set([8, 9]), GUN = new Set([6, 11]);
const OFFHANDS = [
  m => { M.metal(m, '#8a8e92', 0.45); m.lathe(0, 0, 0, [[0.27, -0.01], [0.28, 0], [0.26, 0.01], [0.1, 0.05], [0, 0.05]], 18); m.disc(0, 0, 0, 0.27, 18, -1); m.torus(0, 0.03, 0, 0.17, 0.012, 16, 4); m.box(0, 0.05, 0, 0.12, 0.03, 0.03); },
  m => { M.metal(m, '#c8ccd0', 0.22); m.lathe(0, 0, 0, [[0.22, 0], [0.2, 0.03], [0.08, 0.06], [0, 0.065]], 16); m.disc(0, 0, 0, 0.22, 16, -1); M.flat(m, '#222222'); for (let i = 0; i < 5; i++) { m.push().at(0, 0.045, 0, i * 1.2566); m.box(0.13, -0.01, 0, 0.07, 0.02, 0.03); m.pop(); } },
  m => { M.flat(m, '#8090a0', 0.15, 0.3); m.rbox(0, 0.02, 0, 0.5, 0.03, 0.75, 0.01); M.paint(m, '#e8e8e8'); m.box(0, 0.035, 0.1, 0.4, 0.005, 0.1); },
  m => { M.flat(m, '#1c1c1e', 0.5); m.rbox(0, 0.08, 0, 0.26, 0.16, 0.2, 0.015); M.glow(m, '#60c0ff', 4); m.box(0, 0.16, 0, 0.2, 0.01, 0.04); M.paint(m, '#c02020'); m.cyl(0.08, 0.16, 0.06, 0.02, 0.03, 6); },
  m => { M.metal(m, GOLD, 0.35); for (let i = 0; i < 8; i++) { const a = i * PI / 4; m.tube([[Math.cos(a) * 0.13, -0.15, Math.sin(a) * 0.13], [Math.cos(a) * 0.13, 0.1, Math.sin(a) * 0.13], [0, 0.22, 0]], 0.006, 3); } m.cyl(0, -0.17, 0, 0.14, 0.03, 12, 0.14, 2); M.flat(m, '#f0d040'); m.sphere(0, -0.02, 0, 0.05, 0.05, 0.06, 8); },
  m => { M.paint(m, '#d8d8d0'); m.lathe(0, -0.1, 0, [[0.03, 0], [0.04, 0.1], [0.14, 0.32], [0.13, 0.32]], 12); M.paint(m, '#c02020'); m.lathe(0, 0.17, 0, [[0.125, 0], [0.145, 0.05]], 12); },
  m => { M.leather(m, '#7a1a2a'); m.rbox(0, 0.04, 0, 0.24, 0.07, 0.32, 0.01); M.flat(m, '#e8e0c8', 0.9); m.box(0.01, 0.012, 0, 0.235, 0.055, 0.3); M.metal(m, GOLD); m.box(0, 0.075, 0, 0.12, 0.005, 0.03); },
  m => { M.flat(m, '#c84a20', 0.25); m.lathe(0, 0, 0, [[0, 0], [0.16, 0], [0.18, 0.1], [0.17, 0.1]], 14); m.lathe(0, 0.1, 0, [[0.17, 0], [0.1, 0.04], [0, 0.05]], 14); },
];
function holdWeapon(m, d, k, glowC) {
  const P = d.sk.J[B.prop]; m.bind(B.prop);
  // Guns point along the forearm; long hafts stand upright; the rest point forward.
  const tilt = GUN.has(k) ? PI * 0.92 : LONG.has(k) ? 0.25 : 1.25;
  m.push().at(P[0], P[1], P[2], 0, tilt, 0, 1.15 * (d.wscale || 1));
  if (GUN.has(k)) m.at(0, 0, 0, PI, 0, 0);
  WEAPONS[k % WEAPONS.length](m);
  if (glowC) { M.glow(m, glowC, 3); m.torus(0, GUN.has(k) ? 0.3 : 0.2, GUN.has(k) ? 0.07 : 0, 0.05, 0.012, 10, 4); }
  m.pop();
}
function holdOff(m, d, k) {
  const P = d.sk.J[B.off]; m.bind(k <= 2 ? B.foreL : B.off);
  if (k <= 2) {
    // Mounted so the face points ahead once the forearm is raised.
    const E = lerp3(d.sk.J[B.foreL], d.sk.J[B.handL], 0.55); m.push().at(E[0] + 0.07, E[1] - 0.04, E[2] + 0.02, 0, 0, -2.0, 1.1); m.at(0, 0.1, 0, PI / 2); OFFHANDS[k](m); m.pop();
  }
  else { m.push().at(P[0] + 0.02, P[1] - 0.05, P[2] + 0.05, 0, k === 5 ? PI * 0.6 : k === 4 ? 0 : 0.3, k === 4 ? 0 : -0.3); if (k === 4) m.at(0, -0.25, 0); OFFHANDS[k](m); m.pop(); }
}

function trolley(m, x, y, z, s = 1) {
  m.push().at(x, y, z, 0, 0, 0, s);
  M.metal(m, '#b8bcc0', 0.35);
  const W = 0.27, L = 0.42, y0 = 0.45, y1 = 0.95;
  const c = (sx, sz, top) => [sx * W * (top ? 1 : 0.85) * (sz > 0 ? 0.85 : 1), top ? y1 : y0 + (sz > 0 ? 0.05 : 0), sz * L * (top ? 1 : 0.85)];
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < 4; i++) {
    const a = cs[i], b = cs[(i + 1) % 4];
    for (let k = 0; k <= 3; k++) m.rod(lerp3(c(...a, 0), c(...a, 1), k / 3), lerp3(c(...b, 0), c(...b, 1), k / 3), k === 3 || k === 0 ? 0.014 : 0.007, 4);
    for (let k = 0; k < 6; k++) m.rod(lerp3(c(...a, 0), c(...b, 0), k / 6), lerp3(c(...a, 1), c(...b, 1), k / 6), 0.007, 3);
    m.rod(c(...a, 0), [a[0] * 0.22, 0.1, a[1] * 0.36], 0.014, 4);
    M.flat(m, '#181818', 0.7); m.push().at(a[0] * 0.22, 0.06, a[1] * 0.36, 0, 0, PI / 2); m.cyl(0, -0.02, 0, 0.06, 0.04, 8, 0.06, 2); m.pop(); M.metal(m, '#b8bcc0', 0.35);
  }
  m.box(0, 0.14, 0, 0.44, 0.015, 0.7);
  M.paint(m, '#c02020'); m.rod([-0.3, 1.02, -0.5], [0.3, 1.02, -0.5], 0.022, 6);
  M.rust(m, '#b0a090'); m.push().at(0, 0.72, 0.47, 0, -0.12); m.rbox(0, 0, 0, 0.56, 0.5, 0.03, 0.01); m.pop();
  M.metal(m, '#777777'); for (const sx of [-0.18, 0, 0.18]) m.tube([[sx, 0.75, 0.48], [sx, 0.78, 0.72]], [0.03, 0.002], 5);
  M.cloth(m, '#6a5a40'); m.sphere(0, 0.72, -0.05, 0.22, 0.2, 0.3, 8, 6, (a, b, c2) => 1 + 0.1 * Math.sin(a * 5 + c2 * 4 + b * 3));
  m.pop();
}

// ---------------------------------------------------------------- heroes
const CLASS_WEAPON = { blunt: 1, flask: 11, staff: 8, guitar: 10, nailgun: 6, blade: 4 };
const RARITY_GLOW = [null, null, null, '#c77dff', '#ff8a2a', '#4fe08a'];

export function heroModel(cls, look, gear = {}, q = 1) {
  const C = CLASSES[cls], L = k => LOOK[k].opts[look[k]] ?? LOOK[k].opts[0];
  const skinC = L('skin'), coat = L('coat'), trim = L('trim'), hairC = L('hairC');
  const bw = [0.9, 1, 1.14, 1.08][look.body] || 1, girth = [0.9, 1, 1.1, 1.16][look.body] || 1, hgt = [0.94, 1, 1.06][look.height] || 1;
  const fem = [3, 4, 7].includes(look.hair) && !look.beard ? 1 : 0;
  const sk = humanoid({ h: hgt, w: bw * (fem ? 0.93 : 1), armOut: look.body >= 2 ? 0.03 : 0.01, aux: [0, 0, 0.9] });
  const m = new Mesh(8192), o = look.outfit;
  const pantsC = ['#3a3a40', '#2e3440', '#33343a', '#4a4e58', '#6a6070', '#3a3632'][o];
  const d = { sk, q, girth, belly: look.body === 3 ? 0.6 : look.body === 2 ? 0.15 : 0, fem, chest: look.body === 2 ? 1.1 : 1, skinC, hairC,
    skinM: mm => M.skin(mm, skinC), pants: mm => M.cloth(mm, pantsC), boots: mm => M.leather(mm, o === 4 ? '#d8d0c8' : '#3a2c22'), gloves: mm => M.leather(mm, o === 2 ? '#1c1c1c' : '#4a3a2c'), baggy: 1.08 };
  const coatM = mm => (o === 4 ? M.cloth(mm, mixc(coat, '#e8e0d8', 0.55), 1) : o === 5 ? M.leather(mm, mulc(coat, 0.8)) : M.cloth(mm, coat));
  d.top = coatM; d.topInf = [0.022, 0.04, 0.018, 0.03, 0.03, 0.02][o]; d.puff = [1.2, 1.4, 1.15, 1.3, 1.3, 1.15][o];
  if (o === 4) { d.gloves = null; d.bootH = 0.95; d.boots = mm => M.cloth(mm, '#e0d8d0'); }
  const id = C.id;
  d.extra = (mm, d) => {
    const Y = sk.Y, inf = d.topInf;
    const front = (w0, w1, y0, y1, z, x = 0) => { d.tbind(); loft(mm, [0, 0.25, 0.5, 0.75, 1].map(u => { const y = y0 + (y1 - y0) * u; return { p: [x, Y(y), d.front(y, x) + inf + z], rx: w0 + (w1 - w0) * u, rz: 0.008 }; }), 6, { axis: [0, 1, 0] }); mm.skinFn = null; };
    if (o === 0) {
      skirt(mm, d, 0.62, { mat: coatM, inf: 0.03, rags: 0.05, flare: 1.4 }); collar(mm, d, coatM, 0.07); belt(mm, d); strap(mm, d, '#3a2a1c', 1, inf + 0.012);
      M.metal(mm, '#b09868'); d.tbind(); for (let i = 0; i < 4; i++) for (const s of [1, -1]) mm.sphere(s * 0.07, Y(1.12 + i * 0.08), d.front(1.12 + i * 0.08, 0.07) * 1.04 + inf, 0.012, 0.012, 0.008, 6, 3); mm.skinFn = null;
    } else if (o === 1) {
      skirt(mm, d, 0.2, { mat: coatM, inf: 0.045, open: 0.05, flare: 1.12 });
      M.cloth(mm, '#c8d030', 0.7); d.shell(1.1, 1.42, inf + 0.008, { a0: PI / 2 + 0.2, arc: PI * 2 - 0.4 });
      mm.mat(MAT.flat, '#e0e0e0', { r: 0.25, m: 0.5, e: 0.12 }); for (const y of [1.17, 1.29]) d.shell(y, y + 0.04, inf + 0.014, { a0: PI / 2 + 0.2, arc: PI * 2 - 0.4 });
      collar(mm, d, x => M.hair(x, '#8a7a68'), 0.05, 0.05);
    } else if (o === 2) {
      skirt(mm, d, 0.55, { mat: coatM, inf: 0.025, open: 0.5, flare: 1.3, rags: 0.03 }); collar(mm, d, coatM, 0.06);
      M.cloth(mm, '#d8d4cc'); front(0.005, 0.075, 1.14, 1.47, 0.006); M.cloth(mm, trim, 0.6); front(0.024, 0.014, 1.16, 1.45, 0.016); belt(mm, d, 1.03, mulc(coat, 0.7));
    } else if (o === 3) {
      coatM(mm); d.shell(0.9, 1.0, inf + 0.012); mm.bind(B.chest); M.cloth(mm, mulc(coat, 0.85)); mm.sphere(0, Y(1.5), -0.11, 0.13, 0.09, 0.09, 10, 6);
      d.tbind(); M.cloth(mm, mulc(coat, 0.8)); mm.rbox(0, Y(1.08), d.front(1.08) + inf, 0.2, 0.12, 0.03, 0.012); mm.skinFn = null;
      M.cloth(mm, trim); d.shell(1.25, 1.31, inf + 0.006);
    } else if (o === 4) {
      skirt(mm, d, 0.5, { mat: coatM, inf: 0.035, open: 0.12, flare: 1.3 }); collar(mm, d, x => M.cloth(x, '#f0ece4', 1), 0.03, 0.06); M.cloth(mm, trim); d.shell(1.02, 1.08, inf + 0.015);
    } else {
      skirt(mm, d, 0.3, { mat: x => M.leather(x, mulc(coat, 0.7)), inf: 0.03, open: 0.3, rags: 0.06 });
      M.rust(mm, '#b8b0a8'); d.shell(1.18, 1.42, inf + 0.025, { a0: 0.25, arc: PI - 0.5 }); d.shell(1.15, 1.42, inf + 0.02, { a0: PI + 0.3, arc: PI - 0.6 });
      M.paint(mm, trim, 0.5, 0.4); d.shell(1.27, 1.32, inf + 0.032, { a0: 0.5, arc: PI - 1 });
      pauldron(mm, d, 1, x => M.metal(x, '#8a8e94'), 1.15, 3); pauldron(mm, d, -1, x => M.rust(x), 1.0, 2); belt(mm, d);
    }
    // class signatures keep each silhouette distinct
    const back = -d.torsoAt(1.3).rb - inf;
    if (id === 'knight') {
      if (o !== 5) { pauldron(mm, d, 1, x => M.metal(x, '#a0a4a8', 0.35), 1.25, 3); pauldron(mm, d, -1, x => M.metal(x, '#a0a4a8', 0.35), 1.1, 2); }
      scarf(mm, d, trim);
    } else if (id === 'alchemist') {
      const ap = x => M.leather(x, '#6a5640'); ap(mm); d.shell(1.0, 1.36, inf + 0.014, { a0: PI / 2 - 0.7, arc: 1.4 }); skirt(mm, d, 0.45, { mat: ap, inf: inf + 0.035, arc: 1.5, flare: 1.25 });
      const t = d.torsoAt(1.02); mm.bind(B.hips);
      ['#ff8030', '#80ff40', '#60c0ff', '#ff60c0', '#ffe040'].forEach((c, i) => { const a = [0.2, 0.55, PI - 0.2, PI - 0.55, -0.3][i]; const x = Math.cos(a) * (t.rx + inf + 0.05), z = Math.sin(a) * (t.rf + inf + 0.06); M.glow(mm, c, 2.5); mm.sphere(x, Y(0.97), z, 0.035, 0.045, 0.035, 8, 5); M.flat(mm, '#806040'); mm.cyl(x, Y(0.97) + 0.04, z, 0.014, 0.03, 5); });
      if (!look.back) { mm.bind(B.chest); for (const s of [1, -1]) { M.metal(mm, '#8a7a60'); mm.cyl(s * 0.09, Y(1.08), back - 0.09, 0.075, 0.08, 10); mm.cyl(s * 0.09, Y(1.08) + 0.36, back - 0.09, 0.075, 0.06, 10); M.glow(mm, s > 0 ? '#80ff40' : '#ff8030', 2.2); mm.cyl(s * 0.09, Y(1.08) + 0.08, back - 0.09, 0.065, 0.28, 10, 0.065, false); } }
    } else if (id === 'whisperer') {
      // feathered mantle
      mm.bind(B.chest); const R = rng(4);
      for (let l = 0; l < 3; l++) for (let i = 0; i < 16; i++) {
        const a = (i / 16) * PI * 2 + l * 0.2; if (Math.cos(a - PI / 2) > 0.93) continue;
        M.hair(mm, R.pick(['#7c8494', '#5a6070', '#9aa0ac', '#4e6a68', '#6a5a78']));
        const r0 = 0.09 + l * 0.05, y0 = Y(1.56) - l * 0.035, ca = Math.cos(a), sa = Math.sin(a), len = 0.16 + l * 0.07, ox = 1.25 * sk.w;
        mm.tube([[ca * r0, y0, sa * r0 * 0.85], [ca * (r0 + 0.09) * ox, y0 - 0.05, sa * (r0 + 0.07)], [ca * (r0 + 0.14) * ox, y0 - len - 0.04, sa * (r0 + 0.12)]], [0.035, 0.05, 0.004], 4, { flat: 0.3, up: [ca, 0.5, sa] });
      }
      mm.bind(B.armL, B.chest, 0.5); bird(mm, sk.J[B.armL][0] + 0.03, sk.J[B.armL][1] + 0.1, 0, 1.5);
      pouches(mm, d, 2, '#7a6448');
    } else if (id === 'busker') {
      strap(mm, d, trim, -1, inf + 0.016); M.leather(mm, '#1a1a1a');
      if (!look.back) { mm.bind(B.chest); mm.push().at(0, Y(1.25), back - 0.07, 0, 0, 0.6); M.leather(mm, '#24201e', 0.5); mm.sphere(0, -0.12, 0, 0.17, 0.19, 0.06, 10); mm.sphere(0, 0.08, 0, 0.13, 0.14, 0.06, 10); mm.rbox(0, 0.4, 0, 0.08, 0.45, 0.07, 0.02); mm.pop(); }
      M.metal(mm, '#c0c0c0', 0.3); d.tbind(); for (let i = 0; i < 6; i++) { const a = PI / 2 + (i < 3 ? 0.5 + i * 0.25 : -0.5 - (i - 3) * 0.25), t = d.torsoAt(1.38); mm.sphere(Math.cos(a) * (t.rx + inf), Y(1.39), Math.sin(a) * (t.rf + inf + 0.01), 0.012, 0.012, 0.012, 4, 3); } mm.skinFn = null;
      scarf(mm, d, trim);
    } else if (id === 'architect') {
      for (const s of [1, -1]) { const i = s > 0 ? B.armL : B.armR, A = sk.J[i]; mm.bind(i, B.chest, 0.6); mm.push().at(A[0] + s * 0.03, A[1] + 0.06, 0, 0, 0, -s * 0.4); M.card(mm); mm.box(0, 0, 0, 0.2, 0.025, 0.24); mm.push().at(s * 0.1, 0, 0, 0, 0, -s * 1.0); mm.box(s * 0.07, -0.01, 0, 0.14, 0.02, 0.22); mm.pop(); M.flat(mm, '#b8bcc0', 0.4); mm.box(0, 0.026, 0, 0.05, 0.004, 0.245); mm.pop(); }
      belt(mm, d, 1.0, '#6a4a28', inf + 0.02); pouches(mm, d, 4, '#8a6a40');
      mm.bind(B.hips); M.paint(mm, '#e8c020'); mm.rbox(0.12, Y(0.98), d.front(1.0, 0.1) + inf + 0.05, 0.07, 0.07, 0.04, 0.01);
      if (!look.back) { mm.bind(B.chest); for (let i = 0; i < 3; i++) { M.flat(mm, i === 1 ? '#e8e8e0' : '#3a6ab0', 0.7); mm.rod([-0.12 + i * 0.07, Y(1.0), back - 0.06 - (i % 2) * 0.05], [0.1 + i * 0.07, Y(1.68), back - 0.08 - (i % 2) * 0.05], 0.035, 8); } }
    } else if (id === 'consultant') {
      M.flat(mm, trim, 0.6); d.tbind(); for (const s of [1, -1]) mm.tube([[s * 0.07, Y(1.47), 0.07], [s * 0.05, Y(1.38), d.front(1.38, 0.05) + inf + 0.03], [0, Y(1.27), d.front(1.27) + inf + 0.035]], 0.008, 4);
      M.flat(mm, '#f0f0f0', 0.4); mm.box(0, Y(1.19), d.front(1.22) + inf + 0.04, 0.07, 0.09, 0.008); M.glow(mm, '#5fd0c0', 2); mm.box(0, Y(1.25), d.front(1.22) + inf + 0.046, 0.07, 0.02, 0.006); mm.skinFn = null;
    }
    const covers = [3, 4, 6, 8, 1, 2].includes(look.hat);
    if (look.hat !== 3) { hair(mm, d, covers && [4, 5, 6].includes(look.hair) ? 1 : look.hair, hairC); if (look.face !== 1 && look.face !== 2) beard(mm, d, look.beard, hairC); facewear(mm, d, look.face, trim); }
    hat(mm, d, look.hat, coat, trim);
    backpack(mm, d, look.back, coat, trim);
    const wk = gear.weapon ?? CLASS_WEAPON[C.weapon];
    holdWeapon(mm, d, wk, RARITY_GLOW[gear.rarity || 0]);
    if (gear.offhand != null) holdOff(mm, d, gear.offhand); else if (id === 'knight') holdOff(mm, d, 0);
    if (id === 'knight') { mm.bind(B.aux); trolley(mm, 0, 0, 0.9, 1); }
    d.hold = GUN.has(wk) ? 'gun' : LONG.has(wk) ? 'staff' : 'melee'; d.shield = (gear.offhand ?? (id === 'knight' ? 0 : 9)) <= 2;
  };
  body(m, d);
  return { mesh: m, sk, hold: d.hold, shield: d.shield, aux: id === 'knight', height: 1.85 * hgt };
}

function bird(m, x, y, z, s = 1, c = '#80889a') {
  m.push().at(x, y, z, 0.4, 0, 0, s);
  M.hair(m, c); m.sphere(0, 0.07, 0, 0.055, 0.055, 0.1, 8, 6); M.hair(m, '#4a6a66'); m.sphere(0, 0.12, 0.06, 0.035, 0.045, 0.035, 6, 4);
  M.hair(m, '#6a7080'); m.sphere(0, 0.165, 0.075, 0.032, 0.032, 0.036, 6, 4); M.flat(m, '#d8b080'); m.tube([[0, 0.165, 0.105], [0, 0.158, 0.135]], [0.009, 0.001], 4);
  M.hair(m, '#40444e'); m.box(0, 0.06, -0.13, 0.06, 0.012, 0.1);
  m.pop();
}

export const kit = { M, GOLD, body, head, hair, beard, hat, facewear, scalp, skirt, belt, collar, scarf, pauldron, strap, pouches, holdWeapon, holdOff, mixc, mulc, lerp3, add3, bird, WEAPONS };
