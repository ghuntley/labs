// Four-legged, winged and hopping creatures.
import { Model, clamp, lerp, ss, gauss, add, sub, mul, madd, mix, norm, cross, dot, len, dist, col, shade, tint, mat, wmix, wsum, chainW, curve, curve1, spline, rot, ap, frame, inF, PI, TAU, fbm, noise, rng } from './geo.js';
import { quad, ear, tail, tuft, foot } from './quad.js';
import { snoutHead } from './snout.js';
import { Sculpt } from './sdf.js';
import { sculptMesh } from './skin.js';
import { addEye } from './eyes.js';

const fur = (c, H, o = {}) => mat('fur', c, { scale: 14 / Math.max(0.3, H), fur: 1, wear: 0.1, ...o });
const hairM = (c, H, o = {}) => mat('hair', c, { scale: 16 / Math.max(0.3, H), fur: 0.6, wear: 0, ...o });
// Point on the sculpt surface from an interior origin.
const onS = (sc, o, d, max = 5, off = 0) => { d = norm(d); return madd(o, d, sc.cast(o, d, max) + off); };
const outS = (sc, o, d, max = 5, off = 0) => { d = norm(d); return madd(o, d, sc.exit(o, d, max) + off); };
const bodyW = C => p => C.sc.weights(p, C.M.bi, C.lr * 0.8);

// A row of hair locks along a path (manes, crests).
function mane(C, pts, o = {}) {
  const { M } = C, n = Math.max(4, Math.round((o.n || 14) * Math.min(1.2, M.detail))), r = rng(o.seed || 5), wf = o.w || bodyW(C);
  M.use(o.mat);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, p = spline(pts, t), tg = norm(sub(spline(pts, Math.min(1, t + 0.05)), spline(pts, Math.max(0, t - 0.05))));
    const L = (typeof o.len === 'function' ? o.len(t) : o.len) * (0.8 + 0.4 * r()), w = o.w0 ?? L * 0.25;
    const up = norm(o.dir ? o.dir(t, tg) : cross(tg, [1, 0, 0]));
    const jit = [(r() - 0.5) * (o.jit ?? 0.4), 0, (r() - 0.5) * 0.2];
    const d = norm(add(up, jit)), fall = o.fall || [0, 0, 0];
    const p0 = madd(p, d, -L * 0.15), p1 = add(madd(p, d, L * 0.5), mul(fall, L * 0.25)), p2 = add(madd(p, d, L), mul(fall, L));
    const c = shade(o.mat.c, 0.75 + 0.5 * r()), ww = wf(p);
    M.tube([p0, p1, p2], u => { const q = w * (1 - u * 0.92) * (0.7 + 0.3 * ss(0, 0.3, u)); return [q * (o.flat ?? 0.6), q]; }, { nu: 5, nv: o.nv || 4, w: ww, c: u => shade(c, 0.65 + 0.5 * u), up: tg });
  }
}
function nostrils(H, z, a, r, c = '#2a1c18', o = {}) {
  const { M, S } = H, w = H.fb.nose !== undefined ? [H.fb.nose, 0.6, M.b('head'), 0.4] : 'head', rimC = H.D.paint ? H.D.paint(H.sect(z, a), H.nrm(z, a), H.D.skin.c) : H.D.skin.c;
  for (const k of [1, -1]) { const p = H.sect(z, a * k, -r * 0.15), n = H.nrm(z, a * k), F = frame(H.Wd(n), H.Wd([0, 1, 0])), sx = o.sx ?? 0.75, sy = o.sy ?? 1.2;
    // flared rim around a dark hollow
    M.use(H.D.skin, w); M.torus(H.W(p), r * S, r * 0.38 * S, { F: [F[0], F[2], mul(F[1], -1)], sx, sz: sy, nu: 12, nv: 5, c: rimC });
    M.use(mat('gloss', c, { rough: 0.7 }), w); M.ball(H.W(p), [r * S * sx * 0.95, r * S * sy * 0.95, r * S * 0.3], { F, nu: 8, nv: 5, ao: 0.5 }); }
}
// Band around the head at z (bridles).
function headBand(H, z, wdt, m, o = {}) {
  const { M } = H; M.use(m);
  const a0 = o.a0 ?? -PI, a1 = o.a1 ?? PI, full = a1 - a0 > 6.2;
  M.grid(M.seg(20, 10), 1, (u, v) => { const a = lerp(a0, a1, u), zz = z + (v - 0.5) * wdt + (o.tilt || 0) * Math.cos(a); const p = H.sect(zz, a, o.off ?? 0.02); return { p: H.W(p), w: Math.abs(a) > H.lipA(zz) && zz > H.zc ? H.jw(p) : H.upperW(p) }; }, { wrap: full, flip: true });
}
function headStrap(H, pts, wdt, m) { // pts [[z,a],...]
  const { M } = H; M.use(m, 'head');
  for (const k of [1, -1]) M.tube(t => { const [z, a] = spline(pts, t); return H.W(H.sect(z, a * k, 0.015)); }, wdt * H.S, { nu: 4, nv: 8 });
}
// Band around the torso.
function girth(C, z, wdt, m, o = {}) {
  const { M, sc } = C, wf = bodyW(C), y = lerp(C.hip[1], C.chest[1], (z - C.zH) / C.L) - C.d * 0.15, a0 = o.a0 ?? -PI, a1 = o.a1 ?? PI;
  M.use(m);
  M.grid(M.seg(24, 10), o.nv || 2, (u, v) => { const a = lerp(a0, a1, u), zz = z + (v - 0.5) * wdt, off = (o.off ?? C.w * 0.04) * (o.edge ? Math.sin(v * PI) * 0.6 + 0.4 : 1); const p = outS(sc, [0, y, zz], [Math.sin(a), Math.cos(a), 0], C.d * 3, off); return { p, w: wf(p) }; }, { wrap: a1 - a0 > 6.2, flip: true });
}

// ------------------------------------------------------------------ Donkey
export function donkey(c) {
  const baby = c.is('babyface'), swap = c.is('swapped'), cat = c.is('cattail');
  const grey = '#6f655c', pale = '#b9ab9a', dark = '#2e2622', H = 1.45;
  const skin = fur(grey, H, { scale: 8, sheen: 0.5 });
  const maneM = hairM(dark, H);
  const D = {
    H, len: 0.66, h: 0.68, hipH: 0.7, w: 0.225, d: 0.255, bellyW: 1.14, bellyD: 1.1, bellyDrop: 0.035, chestW: 0.93, chestD: 1.0, rumpW: 1.0, rumpD: 0.98, sag: 0.015,
    legR: 0.08, lowR: 0.55, kneeR: 0.7, legX: 0.13, footH: 0.075, knobs: 1, k: 0.11,
    front: { drop: 0.35, z: 0.03, bend: 0.02 }, hind: { drop: 0.2, bend: -0.14, fz: -0.06, kneeT: 0.56, thick: 1.3, deep: 1.9 },
    neck: { len: 0.4, ang: 1.15, r0: 0.17, r1: 0.12, at: [0, 0.07, 0.14], flat: 0.85 },
    skin, tris: 6500, headR: 0.22, faceSize: 0.32,
    foot: { type: 'hoof', col: '#3b332e', r: 0.058 },
    paint(p, n, base) {
      const under = ss(-0.15, -0.8, n[1]) * ss(0.25, 0.42, p[1]);
      const throat = ss(0.35, 0.85, n[2]) * ss(0.55, 0.75, p[1]) * ss(0.13, 0.03, Math.abs(p[0]));
      let k = mix(base, col(pale), Math.max(under * 0.8, throat * 0.7));
      k = mix(k, shade(base, 0.65), ss(0.5, 1, n[1]) * ss(0.12, 0.0, Math.abs(p[0])) * 0.6);
      k = mix(k, shade(base, 0.55), gauss(p[2] - 0.27 + (0.9 - p[1]) * 0.3, 0.025) * ss(0.65, 0.8, p[1]) * 0.6);
      k = mix(k, col(pale), ss(0.25, 0.1, p[1]) * 0.3);
      return shade(k, 1 + fbm(p[0] * 6, p[1] * 6, p[2] * 6) * 0.12);
    },
    tail: cat ? undefined : { pts: [[0, 0.8, -0.47], [0, 0.74, -0.58], [0, 0.58, -0.62], [0, 0.42, -0.62]], r: [0.035, 0.022, 0.018], n: 3 },
    head(C) {
      const { M } = C, S = baby ? 0.3 : 0.285, L = baby ? 0.72 : 1;
      const Z = z => (z > 0.3 ? 0.3 + (z - 0.3) * L : z);
      const prof = [[-0.6, 0.02, 0.08, -0.02], [-0.54, 0.24, 0.34, -0.3], [-0.36, 0.4, 0.5, -0.56], [-0.08, 0.46, 0.55, -0.7], [0.2, 0.44, 0.52, -0.7], [0.45, 0.35, 0.38, -0.62], [0.7, 0.31, 0.3, -0.58], [0.95, 0.36, 0.36, -0.6], [1.2, 0.42, 0.4, -0.62], [1.4, 0.38, 0.32, -0.58], [1.52, 0.26, 0.18, -0.48], [1.58, 0.1, 0.0, -0.34], [1.6, 0.01, -0.14, -0.24]]
        .map(([z, w, t, b]) => [Z(z), w * (baby ? 1.12 : 1), t * (baby ? 1.12 : 1), b]);
      const er = baby ? 0.24 : 0.175;
      const h = snoutHead(M, {
        S, O: add(C.n1, [0, 0.05, 0.02]), pitch: 0.18, profile: prof, skin, sq: 2.2, nz: 36, na: 28, faceK: 0.8,
        shape(z, a, x, y, w, hh, cy) {
          const jowl = gauss(z - 0.0, 0.3) * gauss(y + 0.35, 0.28); x *= 1 + jowl * 0.2;
          const cheek = gauss(z - Z(0.6), 0.18) * gauss(y + 0.08, 0.15); x *= 1 + cheek * 0.14;
          const flare = gauss(z - Z(1.3), 0.12) * gauss(y - 0.15, 0.12); x *= 1 + flare * 0.1;
          return [x, y]; },
        mouth: { z: Z(0.62), y: -0.26, slope: 0.03, smile: 0.12, smileL: 0.5, open: 0.45, th: 0.1, nT: 5, single: 1, tFrom: 0.45, archF: 0.5, sizeAt: (f, up) => (f < 0.5 ? 1.25 - f * 0.6 : 0.6), lipCol: '#5a4a46', lipK: 0.6, cr: 0.32, mw: 0.3, roof: 0.1, toothCol: '#efe4c4', under: 0.07, archD: 0.16, tBack: 0.07, chin: 1.05 },
        hinge: [0, -0.2, 0.0],
        eye: { x: 0.235 * (baby ? 1.12 : 1), y: 0.2, z: 0.32, r: er, out: 0.5, up: 0.1, iris: baby ? '#3a6aa0' : '#5a3418', iris2: '#b08040', au: baby ? 0.85 : 0.55, al: 0.42, lidCol: '#7d7168', lashes: baby ? 0.5 : 0.22, nl: baby ? 6 : 4 },
        brows: { col: dark, th: 0.3, y: 1.3, arch: 0.25, z: 0.6 },
        nose: [0, 0.15, Z(1.35)], noseR: 0.35, cheek: [0.38, -0.12, 0.4],
        paint(p, n, base) {
          let k = mix(base, col('#a89888'), ss(Z(0.75), Z(1.15), p[2]) * 0.85);
          k = mix(k, col(pale), gauss(Math.hypot(Math.abs(p[0]) - 0.3, p[1] - 0.2, p[2] - 0.4), 0.2) * 0.6);
          k = mix(k, col(pale), ss(-0.3, -0.8, n[1]) * 0.5);
          return k; },
        neckW: p => [M.w('neck2'), ss(-0.1, -0.6, p[2]) * ss(0, -0.5, p[1]) * 0.6],
      });
      nostrils(h, Z(1.36), 0.85, 0.065);
      for (const [s, k] of [['L', 1], ['R', -1]]) ear(M, s, h.W([0.22 * k, 0.4, -0.22]), [0.42 * k, 1, -0.1], { len: 0.42, w: 0.07, th: 0.015, mat: skin, inner: '#a89888', face: [0.45 * k, 0, 1], bend: [0.1 * k, 0, 0.03], cup: 0.7,
        col: v => mix(col(grey), col(dark), ss(0.72, 0.92, v)), shape: t => Math.sin(clamp(t * 0.9 + 0.1) * PI) ** 0.6 * (1 - t * 0.25) + 0.02 });
      M.use(maneM, 'head'); tuft(M, h.W([0, 0.5, -0.05]), [0, 1, 0.5], 0.12, 0.032, { n: 11, spread: 0.7, grav: [0, -0.25, 0.35] });
      return { ...h, top: h.W([0, 0.6, 0]), faceC: h.W([0, -0.05, 0.55]) };
    },
    dress(C) {
      const { M, sc } = C;
      const crest = []; for (let i = 0; i <= 6; i++) { const t = i / 6, o = t < 0.5 ? mix(add(C.chest, [0, 0.05, 0.0]), C.n2, t * 2) : mix(C.n2, C.n1, t * 2 - 1); crest.push(outS(sc, o, [0, 0.55, -1], 0.5, -0.005)); }
      mane(C, crest, { mat: maneM, n: 40, len: t => 0.055 + 0.03 * Math.sin(t * PI), w0: 0.035, jit: 0.35, flat: 0.8, fall: [0, 0, -0.3] });
      if (cat) tail(M, [[0, 0.8, -0.47], [0, 0.74, -0.72], [0, 0.9, -0.92], [0, 1.15, -0.92], [0, 1.25, -0.82]], [0.04, 0.038, 0.035, 0.03], fur('#d8862e', 1), { n: 4, c: t => (Math.sin(t * 30) > 0.3 ? col('#9a4a18') : col('#d8862e')), nv: 24 });
      else { M.use(maneM, 'tail3'); tuft(M, [0, 0.45, -0.62], [0, -1, -0.05], 0.17, 0.042, { n: 12, spread: 0.35, grav: [0, -0.1, 0] }); }
    },
    style: swap ? { swagger: 1, stride: 0.9, lift: 1.3 } : { lift: 1.2, wag: 0.4, neck: -0.05, gesture: 1.3 },
    info: { rest: swap ? 'smirk' : { sm: 0.4, sneer: 0.5, jaw: 0.08, bi: 0.2 }, restW: swap ? 0.7 : 1, eye: baby ? [0.66, 0.6, 0, 1] : [0.6, 0.5, 0, 1], graze: 1.5, sitA: 0.6, sitDrop: 0.45, frizzK: 0.03, furLen: 0.008, ...(swap ? { fidgets: ['_look', '_qstamp'] } : {}) },
  };
  return quad(D, c.q);
}

// ------------------------------------------------------------------ horses
export function horse(c) {
  const V = { chauncey: ['#d8d4cc', '#e8e2d4', '#b8a8a0'], black: ['#2a2624', '#1a1716', '#3a3230'], bay: ['#6a3a20', '#1e1814', '#3a2a24'], barded: ['#5a5048', '#2a2420', '#3a3230'] }[c.costume] || ['#6a3a20', '#1e1814', '#3a2a24'];
  const H = 2.1, [coat, maneC, muz] = V, skin = fur(coat, H, { scale: 7, sheen: 0.6, rough: 0.6 }), maneM = hairM(maneC, H, { scale: 8 });
  const bay = c.is('bay'), white = c.is('chauncey');
  return quad({
    H, len: 1.15, h: 1.3, hipH: 1.3, w: 0.27, d: 0.34, bellyW: 1.05, bellyD: 1.0, chestW: 0.95, chestD: 1.05, rumpW: 1.05, sag: 0.03,
    legR: 0.1, lowR: 0.45, kneeR: 0.62, legX: 0.16, footH: 0.12, knobs: 1, k: 0.14,
    front: { drop: 0.3, z: 0.05, bend: 0.015 }, hind: { drop: 0.15, bend: -0.13, fz: -0.08, kneeT: 0.55, thick: 1.4, deep: 2.3 },
    neck: { len: 0.72, ang: 0.95, r0: 0.24, r1: 0.13, at: [0, 0.08, 0.22], flat: 0.7, curve: -0.08 },
    skin, tris: 6000, headR: 0.25, faceSize: 0.36, cell: 0.034,
    foot: { type: 'hoof', col: white ? '#8a7a6a' : '#2a2420', r: 0.07 },
    paint(p, n, base) { let k = base; if (bay) k = mix(base, col(maneC), ss(0.75, 0.5, p[1])); if (white) k = shade(base, 0.92 + 0.12 * noise(p[0] * 9, p[1] * 9, p[2] * 9)); return shade(k, 1 + fbm(p[0] * 4, p[1] * 4, p[2] * 4) * 0.1); },
    tail: { pts: [[0, 1.5, -0.82], [0, 1.45, -1.0], [0, 1.1, -1.08], [0, 0.6, -1.05]], r: [0.05, 0.09, 0.1, 0.04], n: 4, mat: maneM, shape: (a, t) => 1 + 0.15 * Math.sin(a * 7 + t * 5), g: 0.4 },
    head(C) {
      const { M } = C, S = 0.3;
      const h = snoutHead(M, { S, O: add(C.n1, [0, 0.03, 0.03]), pitch: 0.75, skin, sq: 2.4, faceK: 0.8,
        profile: [[-0.5, 0.02, 0.1, 0], [-0.42, 0.25, 0.35, -0.3], [-0.2, 0.38, 0.45, -0.6], [0.1, 0.4, 0.45, -0.7], [0.45, 0.34, 0.4, -0.6], [0.8, 0.26, 0.33, -0.45], [1.2, 0.23, 0.28, -0.4], [1.5, 0.26, 0.27, -0.42], [1.7, 0.24, 0.2, -0.38], [1.8, 0.12, 0.05, -0.28], [1.84, 0.01, -0.1, -0.18]],
        shape(z, a, x, y) { x *= 1 + gauss(z - 0.1, 0.3) * gauss(y + 0.35, 0.25) * 0.15; return [x, y]; },
        mouth: { z: 1.25, y: -0.2, open: 0.35, th: 0.07, cr: 0.25, mw: 0.22, back: 0.5 }, hinge: [0, -0.25, 0.2],
        eye: { x: 0.3, y: 0.12, z: 0.3, r: 0.12, out: 1.6, up: 0.1, iris: '#3a2010', au: 0.6, al: 0.45, lashes: white ? 0.4 : 0 },
        nose: [0, 0.1, 1.65], paint(p, n, base) { let k = mix(base, col(muz), ss(1.3, 1.6, p[2]) * 0.8); if (bay) k = mix(k, col('#e8e0d0'), ss(0.09, 0.05, Math.abs(p[0])) * ss(0.2, 0.6, n[1]) * ss(0.2, 0.4, p[2])); return k; },
        neckW: p => [M.w('neck2'), ss(-0.1, -0.5, p[2]) * 0.5] });
      nostrils(h, 1.66, 0.9, 0.07);
      for (const [s, k] of [['L', 1], ['R', -1]]) ear(M, s, h.W([0.22 * k, 0.35, -0.25]), [0.3 * k, 1, 0.15], { len: 0.18, w: 0.045, mat: skin, inner: '#6a5a55' });
      M.use(maneM, 'head'); tuft(M, h.W([0, 0.42, -0.1]), h.Wd([0, 0.4, 1]), 0.2, 0.04, { n: 7, spread: 0.4, grav: [0, -0.4, 0] });
      const tack = mat('leather', white ? '#7a1a20' : '#3a2416');
      headBand(h, 1.15, 0.12, tack); headBand(h, -0.12, 0.1, tack, { tilt: -0.1 }); headStrap(h, [[-0.15, 1.3], [0.5, 1.9], [1.15, 1.7]], 0.03, tack);
      M.use(mat('metal', '#d8b050'), 'head'); for (const k of [1, -1]) M.torus(h.W([0.27 * k, -0.2, 1.25]), 0.03, 0.006, { R: rot(0, 0, PI / 2), nu: 10, nv: 4 });
      return { ...h, top: h.W([0, 0.5, 0]), faceC: h.W([0, -0.1, 0.7]) };
    },
    dress(C) {
      const { M, sc } = C, crest = [];
      for (let i = 0; i <= 6; i++) { const t = i / 6, o = t < 0.5 ? mix(add(C.chest, [0, 0.1, 0.0]), C.n2, t * 2) : mix(C.n2, C.n1, t * 2 - 1); crest.push(outS(sc, o, [0, 0.7, -1], 0.8, -0.01)); }
      mane(C, crest, { mat: maneM, n: 34, len: t => 0.3 + 0.1 * Math.sin(t * PI), w0: 0.06, dir: (t, tg) => add(cross(tg, [1, 0, 0]), [0.9, 0, 0]), fall: [0.5, -1.1, -0.1], nv: 6, jit: 0.3 });
      const cloth = mat(white ? 'velvet' : 'cloth', { chauncey: '#8a1c28', black: '#3a1a4a', bay: '#2a4a7a', barded: '#6a1a1a' }[c.costume] || '#2a4a7a'), gold = mat('metal', '#d8b050'), lea = mat('leather', '#4a2c1a');
      if (c.is('barded')) { // caparison
        const wf = bodyW(C); M.use(cloth);
        M.grid(M.seg(28, 12), M.seg(14, 6), (u, v) => { const z = lerp(C.zH - 0.3, C.zC + 0.3, v), a = lerp(-2.3, 2.3, u), aa = clamp(a, -1.5, 1.5); let p = outS(sc, [0, 1.25, clamp(z, C.zH - 0.1, C.zC + 0.1)], [Math.sin(aa), Math.cos(aa), (z - clamp(z, C.zH - 0.1, C.zC + 0.1)) * 3], 1, 0.03);
          if (Math.abs(a) > 1.5) { const e = (Math.abs(a) - 1.5) / 0.8; p = [p[0] + Math.sign(a) * (0.05 + e * 0.06 + Math.sin(v * 40) * 0.015 * e), p[1] - e * 0.55, p[2]]; }
          return { p, w: wf([p[0], Math.max(p[1], 1.0), p[2]]), c: Math.abs(a) > 2.15 ? col('#d8b050') : cloth.c }; }, { flip: false });
        M.info.double = true;
        const st = mat('metal', '#9aa0a8'); M.use(st, 'head'); const h = C.H; M.grid(8, 8, (u, v) => h.W(h.sect(lerp(0.0, 1.5, v), lerp(-0.9, 0.9, u), 0.05)), { flip: true });
      } else { girth(C, 0.08, 0.6, cloth, { a0: -1.9, a1: 1.9, nv: 4, off: 0.015 }); girth(C, 0.08, 0.64, gold, { a0: -1.95, a1: 1.95, nv: 1, off: 0.01 }); }
      girth(C, 0.2, 0.08, lea, { off: 0.025 });
      // saddle
      const top = onS(sc, [0, 1.3, 0.08], [0, 1, 0], 1)[1]; M.use(lea, 'spine');
      M.tube(t => [0, top + 0.03 + (t - 0.5) ** 2 * 0.5, lerp(-0.2, 0.36, t)], t => [0.2 - 0.06 * t, 0.05], { nu: 12, nv: 8, round0: 0.5, round1: 0.5 });
      for (const k of [1, -1]) { M.use(lea, 'spine'); M.tube([[0.2 * k, top, 0.12], [0.33 * k, top - 0.25, 0.12], [0.34 * k, top - 0.6, 0.14]], [0.006, 0.025], { ell: true, nu: 4, nv: 4, up: [0, 0, 1] }); M.use(gold, 'spine'); M.torus([0.35 * k, top - 0.66, 0.14], 0.06, 0.01, { R: rot(0, 0, PI / 2), nu: 10, nv: 4 }); }
      C.D.seat = [0, top + 0.07, 0.08];
      if (white) { M.use(mat('feather', '#c02030', { scale: 6 }), 'head'); tuft(M, C.H.W([0, 0.45, -0.15]), [0, 1, -0.2], 0.35, 0.05, { n: 6, spread: 0.3, grav: [0, -0.3, -0.5] }); }
    },
    info: { eye: [0.75, 0.55, 0, 1], graze: 1.5, sitA: 0.5, sitDrop: 0.5, furLen: 0.006, tailK: 0.8, pawK: 0.5 },
  }, c.q);
}

// ------------------------------------------------------------------ small furry heads
// A compact rounded head for cats and critters.
function critterHead(C, o) {
  const { M } = C, S = o.S, L = o.len ?? 1, Wd = o.w ?? 1, skin = o.skin || C.D.skin;
  const Z = z => (z > 0.4 ? 0.4 + (z - 0.4) * L : z);
  const prof = (o.profile || [[-0.95, 0.02, 0.05, -0.05], [-0.85, 0.45, 0.45, -0.4], [-0.55, 0.8, 0.75, -0.65], [-0.1, 0.95, 0.85, -0.75], [0.3, 0.9, 0.78, -0.72], [0.6, 0.7, 0.55, -0.65], [0.85, 0.5, 0.25, -0.58], [1.05, 0.36, 0.08, -0.5], [1.18, 0.18, -0.05, -0.4], [1.22, 0.01, -0.2, -0.26]])
    .map(([z, w, t, b]) => [Z(z), w * Wd, t, b]);
  const er = o.er ?? 0.24, my = o.my ?? -0.36;
  const h = snoutHead(M, { S, O: add(C.n1, mul(o.off || [0, 0.3, 0.2], S)), pitch: o.pitch ?? 0.05, profile: prof, skin, sq: 2.1, nz: o.nz || 22, na: o.na || 22, nj: 8, aux: o.aux,
    shape: o.shape || ((z, a, x, y) => { x *= 1 + gauss(z - 0.2, 0.4) * gauss(y + 0.3, 0.3) * (o.cheek ?? 0.15); return [x, y]; }),
    mouth: { z: Z(o.mz ?? 0.65), y: my, smile: 0.06, smileL: 0.3, open: 0.5, th: 0.08, nT: 6, fangs: o.fangs ? 1 : 0, single: o.buck ? 1 : 0, tFrom: o.buck ? 0.85 : 0.4, archF: o.buck ? 0.9 : 0.4, sizeAt: o.buck ? (f, up) => (up && f < 0.3 ? 2 : 0) : o.fangs ? f => (Math.abs(f - 0.4) < 0.1 ? 1.8 : 0.5) : undefined, teeth: o.teeth ?? !!(o.fangs || o.buck), cr: 0.3, mw: 0.3, roof: 0.1, tipR: 0.2, under: 0.08, ...(o.mouth || {}) },
    hinge: [0, my + 0.1, 0.0],
    eye: { x: (o.ex ?? 0.4) * Wd, y: o.ey ?? 0.18, z: o.ez ?? 0.62, r: er, out: o.out ?? 0.35, up: 0.05, iris: o.iris || '#4a8a3a', iris2: o.iris2 || '#d0c060', au: o.au ?? 0.7, al: 0.55, tilt: o.tilt ?? 0.1, lashes: o.lashes || 0, lidCol: o.lidCol },
    brows: o.brows, nose: [0, -0.05, Z(1.1)], noseR: 0.3, cheek: [0.6 * Wd, -0.25, 0.5], cheekR: 0.35, paint: o.paint,
    neckW: p => [M.w('neck2'), ss(-0.3, -0.9, p[2]) * ss(0, -0.6, p[1]) * 0.5] });
  if (o.noseC !== false) { M.use(mat('gloss', o.noseC || '#d08080', { rough: 0.35 }), [h.fb.nose, 1]); const r = (o.noseR ?? 0.13) * S; M.ball(h.W([0, o.noseY ?? -0.06, Z(1.16)]), [r * 1.3, r * 0.9, r], { nu: 10, nv: 6, R: h.R }); }
  if (o.whiskers && M.detail > 0.5) { M.use(mat('gloss', '#f0ece4', { rough: 0.5 }), 'head'); for (const k of [1, -1]) for (let i = 0; i < 3; i++) { const a = [0.25 * k, -0.2 - i * 0.05, Z(1.0)]; M.tube([h.W(a), h.W([0.8 * k, -0.12 - i * 0.12, Z(1.05)]), h.W([1.4 * k, -0.15 - i * 0.25, Z(0.95)])], t => 0.012 * S * (1 - t * 0.8), { nu: 3, nv: 4 }); } }
  if (o.ear) for (const [s, k] of [['L', 1], ['R', -1]]) { const e = o.ear; ear(M, s, h.W([(e.x ?? 0.5) * k * Wd, e.y ?? 0.6, e.z ?? -0.15]), [(e.dx ?? 0.45) * k, 1, e.dz ?? 0], { len: e.len * S, w: e.w * S, th: (e.th ?? 0.08) * S, mat: skin, inner: e.inner || '#d8a0a0', face: [0.3 * k, 0, 1], bend: e.bend ? [e.bend[0] * k, e.bend[1], e.bend[2]] : undefined, col: e.col ? v => e.col(v, k) : undefined, shape: e.point ? t => (1 - t) ** 0.8 * 0.95 + 0.03 : e.shape, cup: 0.6 }); }
  o.extra?.(h, Z);
  return { ...h, top: h.W([0, 0.9, 0]), faceC: h.W([0, 0, 0.4]) };
}
const catPaint = (kind, base, alt) => (p, n) => { // p in normalised body units
  if (kind === 'calico') { const a = noise(p[0] * 5 + 3, p[1] * 5, p[2] * 5), b = noise(p[0] * 6, p[1] * 6 + 9, p[2] * 6); let k = mix(base, col('#c8742a'), ss(0.1, 0.25, a)); k = mix(k, col('#2e2622'), ss(0.25, 0.4, b)); return mix(k, base, ss(-0.2, -0.6, n[1])); }
  return mix(base, col(alt), ss(-0.2, -0.7, n[1]) * 0.7);
};

export function cat(c) {
  const H = 0.4, kind = c.costume, base = { white: '#e6e0d6', grey: '#7c7c80', calico: '#e6ddd0' }[kind] || '#7c7c80';
  const skin = kind === 'grey' ? mat('tabby', base, { c2: '#3e3e44', scale: 6, fur: 1, wear: 0 }) : fur(base, 0.6, { wear: 0 });
  const alt = kind === 'grey' ? '#b8b4b0' : '#f4f0ea', P = catPaint(kind, col(base), alt);
  return quad({
    H, len: 0.26, h: 0.22, hipH: 0.23, w: 0.062, d: 0.07, legR: 0.024, lowR: 0.7, kneeR: 0.85, legX: 0.036, footH: 0.02, k: 0.03,
    front: { drop: 0.3, bend: -0.04 }, hind: { bend: -0.15, fz: -0.02, thick: 1.2, deep: 1.8 },
    neck: { len: 0.09, ang: 1.0, r0: 0.05, r1: 0.042, at: [0, 0.02, 0.04] },
    skin, tris: 3000, headR: 0.07, faceSize: 0.09, foot: { type: 'paw', r: 0.024, col: kind === 'grey' ? alt : undefined },
    paint: P, aux: (p, n) => ss(-0.6, 0, n[1]),
    tail: { pts: [[0, 0.25, -0.19], [0, 0.27, -0.3], [0, 0.36, -0.36], [0, 0.46, -0.35], [0, 0.5, -0.31]], r: [0.02, 0.018, 0.017, 0.015], n: 4, c: (t, a, p) => P(p, [0, 1, 0]) },
    head: C => critterHead(C, { S: 0.068, len: 0.6, w: 1.08, cheek: 0.2, er: 0.27, ex: 0.4, ez: 0.6, iris: kind === 'white' ? '#4a90c8' : '#7aa83a', iris2: '#e0e080', fangs: 1, whiskers: 1, aux: 0.8, lashes: kind === 'calico' ? 0.4 : 0, noseC: '#d88a90',
      paint: (p, n, b) => kind === 'calico' ? mix(mix(b, col('#c8742a'), ss(0.1, 0.3, p[0]) * ss(-0.1, 0.2, p[1])), col('#2e2622'), ss(-0.2, -0.4, p[0]) * ss(0, 0.3, p[1])) : mix(b, col(alt), ss(0.6, 0.85, p[2]) * ss(0.1, -0.2, p[1])),
      ear: { len: 0.75, w: 0.38, point: 1, col: kind === 'calico' ? (v, k) => col(k > 0 ? '#c8742a' : '#2e2622') : undefined } }),
    dress(C) { if (kind !== 'grey') { const { M } = C; M.use(mat('satin', kind === 'white' ? '#d86a90' : '#3a6ab0'), 'neck'); M.torus(mix(C.n0, C.n1, 0.5), 0.047, 0.008, { R: rot(-0.57), nu: 16, nv: 5 }); } },
    info: { eye: [0.78, 0.4, 0.8, 1], noGraze: 1, sitA: 0.7, sitDrop: 0.5, furLen: 0.006, tailK: 1.3, wag: 0.3 },
  }, c.q);
}

export function critter(c) {
  const kind = c.costume;
  if (kind === 'deer') { // a fawn
    const H = 0.5, base = '#9a6234', skin = mat('spots', base, { c2: '#f0e4d0', scale: 14, fur: 0.5, wear: 0, rough: 0.8 }), pale = col('#eadcc4');
    return quad({ H, len: 0.3, h: 0.33, w: 0.07, d: 0.085, legR: 0.024, lowR: 0.45, kneeR: 0.6, legX: 0.042, footH: 0.025, k: 0.035, cell: 0.0105,
      hind: { bend: -0.14, fz: -0.02 }, neck: { len: 0.15, ang: 1.15, r0: 0.05, r1: 0.035, at: [0, 0.02, 0.05] }, skin, tris: 3000, headR: 0.07, faceSize: 0.1,
      foot: { type: 'hoof', col: '#2a201a' }, aux: (p, n) => ss(0.0, 0.5, n[1]) * ss(0.3, 0.34, p[1]) * ss(0.2, 0.1, p[2]),
      paint: (p, n, b) => mix(b, pale, Math.max(ss(-0.2, -0.7, n[1]), ss(0.5, 0.9, n[2]) * ss(0.3, 0.36, p[1]) * 0.8)),
      tail: { pts: [[0, 0.37, -0.22], [0, 0.36, -0.26], [0, 0.32, -0.27]], r: [0.018, 0.02, 0.008], n: 3, mat: fur('#eadcc4', 0.5) },
      head: C => critterHead(C, { S: 0.06, len: 1.5, w: 0.85, er: 0.27, out: 0.6, ex: 0.42, iris: '#2a1a10', iris2: '#6a4a30', lashes: 0.5, noseC: '#1e1614', noseR: 0.18, skin: fur(base, 0.5), pitch: 0.2, paint: (p, n, b) => mix(b, pale, ss(-0.2, -0.4, p[1]) * 0.8), ear: { len: 1.4, w: 0.45, dx: 1.1, x: 0.55, y: 0.45, inner: '#e0c8b8' } }),
      info: { eye: [0.8, 0.6, 0, 1], graze: 1.6, sitA: 0.3, sitDrop: 0.6, furLen: 0.004, pawK: 0.4 } }, c.q);
  }
  const V = {
    rabbit: { base: '#a08a74', pale: '#efe8dc', len: 0.2, h: 0.17, hipH: 0.19, w: 0.1, d: 0.11, S: 0.085, hl: 0.6, ear: { len: 2.3, w: 0.36, dx: 0.25, dz: -0.25, x: 0.35, y: 0.65 }, buck: 1, noseC: '#d88a90',
      tail: { pts: [[0, 0.17, -0.2], [0, 0.18, -0.24], [0, 0.2, -0.26]], r: [0.03, 0.045, 0.02], n: 3, pale: 1 } },
    squirrel: { base: '#b0602a', pale: '#f0dcc0', len: 0.18, h: 0.16, hipH: 0.17, w: 0.075, d: 0.085, S: 0.075, hl: 0.8, ear: { len: 0.7, w: 0.3, point: 1, dx: 0.3 }, buck: 1, noseC: '#5a3028',
      tail: { pts: [[0, 0.16, -0.15], [0, 0.2, -0.3], [0, 0.38, -0.32], [0, 0.5, -0.24], [0, 0.5, -0.14]], r: [0.03, 0.07, 0.085, 0.07, 0.03], n: 4 } },
    raccoon: { base: '#7a7672', pale: '#d8d4cc', len: 0.26, h: 0.2, hipH: 0.23, w: 0.1, d: 0.11, S: 0.085, hl: 1.1, ear: { len: 0.6, w: 0.35, point: 1, inner: '#3a3634' }, fangs: 1, noseC: '#1a1614', mask: 1,
      tail: { pts: [[0, 0.22, -0.22], [0, 0.2, -0.34], [0, 0.22, -0.46], [0, 0.28, -0.55]], r: [0.035, 0.055, 0.055, 0.03], n: 4, rings: 1 } },
  }[kind] || {};
  const H = 0.5, skin = fur(V.base, 0.6, { wear: 0 }), pale = col(V.pale), dark = col('#26221f');
  return quad({ H, len: V.len, h: V.h, hipH: V.hipH, w: V.w, d: V.d, rumpW: 1.1, rumpD: 1.1, chestW: 0.9, legR: V.w * 0.33, lowR: 0.75, kneeR: 0.9, legX: V.w * 0.6, footH: 0.022, k: V.w * 0.5,
    front: { drop: 0.4, bend: -0.05, r: 0.85 }, hind: { bend: -0.1, fz: 0.0, thick: 1.5, deep: 2.2, r: 1.2 },
    neck: { len: 0.07, ang: 1.0, r0: V.w * 0.7, r1: V.w * 0.6, at: [0, V.d * 0.3, V.d * 0.5] }, skin, tris: 2800, headR: V.S, faceSize: V.S * 1.3,
    foot: { type: 'paw', r: V.w * 0.3, col: V.mask ? '#2e2a28' : undefined }, hindFoot: { type: 'paw', r: V.w * 0.33, len: V.w * 0.9, col: V.mask ? '#2e2a28' : undefined },
    paint: (p, n, b) => { let k = mix(b, pale, Math.max(ss(-0.2, -0.7, n[1]), ss(0.4, 0.9, n[2]) * 0.8)); if (V.mask) k = mix(k, dark, ss(0.1, 0.05, p[1])); return k; },
    tail: { ...V.tail, mat: V.tail.pale ? fur(V.pale, 0.6) : skin, nv: 16, c: V.tail.rings ? t => (Math.sin(t * 22) > 0 ? dark : col(V.base)) : undefined, shape: (a, t) => 1 + 0.08 * Math.sin(a * 6 + t * 9) },
    head: C => critterHead(C, { S: V.S, len: V.hl, w: V.mask ? 1.15 : 1.05, cheek: V.mask ? 0.3 : 0.2, er: 0.26, iris: '#2a1a10', iris2: '#6a4a30', buck: V.buck, fangs: V.fangs, noseC: V.noseC, whiskers: 1, ear: V.ear, lidCol: V.mask ? '#26221f' : undefined, pitch: 0.1,
      paint: (p, n, b) => { let k = mix(b, pale, ss(0.55, 0.8, p[2]) * ss(0.15, -0.1, p[1])); if (V.mask) { k = mix(k, pale, gauss(p[1] - 0.5, 0.12) * ss(0.2, 0.5, p[2])); k = mix(k, dark, gauss(p[1] - 0.15 + Math.abs(p[0]) * 0.15, 0.2) * ss(0.1, 0.3, p[2]) * ss(0.05, 0.2, Math.abs(p[0])) * 1.3 > 0.5 ? 1 : 0); } return k; } }),
    info: { eye: [0.82, 0.65, 0, 0.6], hop: kind !== 'raccoon', noGraze: 1, sitA: 0.9, sitDrop: 0.45, furLen: 0.008, tailUpK: 0.3 } }, c.q);
}

// ------------------------------------------------------------------ wings
// Two-sided membrane between curves.
function sheet(M, nu, nv, fn, o = {}) {
  for (const f of [false, true]) M.grid(nu, nv, (u, v) => { const r = fn(u, v); return f && o.under ? { ...r, c: mix(r.c || M.curC, o.under, 0.6) } : r; }, { flip: f });
}
// Bat wing spread along +X. span in metres.
function batWing(M, root, span, o) {
  const chord = o.chord ?? span * 0.55, r = o.r ?? span * 0.025;
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const P = (x, y, z) => [root[0] * k + x * k * span, root[1] + y * span, root[2] + z * span];
    const j0 = P(0, 0, 0), j1 = P(0.3, 0.12, -0.04), j2 = P(0.55, 0.2, 0.1), j3 = P(1, 0.05, -0.12);
    const b = [M.bone('wing1' + s, 'chest', j0), M.bone('wing2' + s, 'wing1' + s, j1), M.bone('wing3' + s, 'wing2' + s, j2)];
    M.use(o.bone);
    M.tube([j0, j1], t => r * lerp(1.5, 1.1, t), { nu: 8, nv: 3, w: [b[0], 1], round1: 1 });
    M.tube([j1, j2], t => r * lerp(1.1, 0.9, t), { nu: 8, nv: 3, w: [b[1], 1], round0: 1, round1: 1 });
    M.tube([j2, P(0.8, 0.17, 0.04), j3], t => r * lerp(0.9, 0.15, t), { nu: 6, nv: 6, w: [b[2], 1] });
    if (o.claw) { M.use(o.claw, [b[2], 1]); M.tube([j2, P(0.57, 0.26, 0.16), P(0.6, 0.27, 0.2)], t => r * 0.8 * (1 - t) + r * 0.05, { nu: 6, nv: 3 }); }
    const cz = chord / span;
    const tips = [j3, P(0.86, -0.02, -cz * 0.75), P(0.6, -0.06, -cz * 1.05), P(0.32, -0.08, -cz)];
    const anchor = o.anchor ? [o.anchor[0] * k, o.anchor[1], o.anchor[2]] : P(0.02, -0.1, -cz * 0.8);
    M.use(o.bone, [b[2], 1]);
    for (let i = 1; i < tips.length; i++) M.tube([j2, add(mix(j2, tips[i], 0.5), [0, span * 0.03, 0]), tips[i]], t => r * lerp(0.6, 0.12, t), { nu: 5, nv: 5 });
    M.use(o.mem);
    const base = o.mem.c, edge = o.edge ? col(o.edge) : shade(base, 0.7);
    const fing = (i, t) => { const e = tips[i]; const m = i === 0 ? spline([j2, P(0.8, 0.17, 0.04), j3], t) : add(mix(j2, e, t), [0, span * 0.03 * Math.sin(t * PI), 0]); return m; };
    for (let i = 0; i < tips.length - 1; i++) sheet(M, M.seg(5, 3), M.seg(6, 3), (u, v) => {
      const sc = 1 - Math.sin(u * PI) * 0.18, t = 0.02 + v * 0.98 * sc; let p = mix(fing(i, t), fing(i + 1, t), u); p = add(p, [0, -Math.sin(u * PI) * span * 0.03 * v, 0]);
      return { p, w: [b[2], 1], c: mix(base, edge, v * v * 0.8 + 0.2 * Math.sin(u * PI)), ao: 0.8 + 0.2 * v }; });
    // inner panel from the arm back to the body
    const lead = t => (t < 0.5 ? mix(j0, j1, t * 2) : mix(j1, j2, t * 2 - 1));
    const wAt = (u, v) => { const arm = u < 0.5 ? wmix([M.b('chest'), 1], [b[0], 1], ss(0, 0.15, u)) : wmix([b[0], 1], [b[1], 1], ss(0.4, 0.6, u)); const outer = wmix(arm, [b[2], 1], Math.max(ss(0.8, 1, u), ss(0.3, 1, u) * v)); return wmix(outer, [M.b(o.anchorBone || 'spine'), 1], (1 - ss(0, 0.35, u)) * v); };
    sheet(M, M.seg(8, 4), M.seg(6, 3), (u, v) => {
      const L = lead(u), T = add(mix(anchor, tips[3], u), [0, 0, Math.sin(u * PI) * chord * 0.15]);
      const p = mix(mix(L, T, v), fing(3, v), ss(0.7, 1, u));
      return { p, w: wAt(u, v), c: mix(base, edge, v * v * 0.8), ao: 0.8 + 0.2 * v }; });
  }
}
function spike(M, at, dir, L, r, bend = [0, 0, -0.3], w) { const d = norm(dir); M.tube([madd(at, d, -r * 0.5), madd(at, d, L * 0.5), add(madd(at, d, L), mul(bend, L))], t => r * (1 - t) ** 0.9 + r * 0.03, { nu: M.seg(7, 4), nv: M.seg(5, 2), w }); }

// ------------------------------------------------------------------ Dragon
export function dragon(c) {
  const H = 7, red = '#a8404e', deep = '#7a2c48', belly = '#e0a088';
  const skin = mat('scales', red, { scale: 1.6, bump: 1.0, rough: 0.45, vary: 0.35, wear: 0.1, sss: 0.3 }), horn = mat('horn', '#e6dcc4', { scale: 2 }), mem = mat('leather', '#b04a5a', { scale: 0.8, bump: 0.4, sss: 0.8, wear: 0, rough: 0.6 });
  const bel = col(belly);
  return quad({
    H, len: 3.2, h: 3.3, hipH: 2.5, w: 1.25, d: 1.4, back: 0.55, chestW: 0.95, chestD: 1.0, bellyW: 0.95, bellyD: 0.95, rumpW: 1.25, rumpD: 1.15, rumpL: 0.4,
    legR: 0.42, lowR: 0.6, kneeR: 0.8, legX: 0.85, footH: 0.35, k: 0.55,
    front: { drop: 0.35, z: 0.3, bend: -0.1, r: 0.8, fz: 0.3, splay: 1.05 }, hind: { drop: 0.2, bend: -0.12, fz: 0.1, thick: 1.5, deep: 2.3, r: 1.25, kneeT: 0.55 },
    neck: { len: 2.5, ang: 1.2, r0: 1.0, r1: 0.55, at: [0, 0.5, 0.8], curve: 0.1 },
    skin, tris: 6000, headR: 1.1, faceSize: 1.6, cell: 0.15,
    foot: { type: 'paw', r: 0.38, len: 0.6, claw: '#e6dcc4', clawL: 0.7 },
    paint(p, n, base) { const front = p[1] > 3.6 ? ss(0.2, 0.6, n[2]) * ss(0.6, 0.3, Math.abs(p[0])) : ss(-0.2, -0.6, n[1] - (p[2] > 1.5 ? n[2] * 0.9 : 0)) * ss(0.9, 0.5, Math.abs(p[0]));
      let k = mix(base, col(deep), ss(0.3, 1, n[1]) * 0.6 + fbm(p[0], p[1], p[2]) * 0.3); return mix(k, bel, front); },
    tail: { sculpt: 1, pts: [[0, 2.5, -2.5], [0, 2.0, -4.0], [0, 1.2, -5.5], [0.4, 0.6, -7.0], [1.2, 0.45, -8.3], [2.2, 0.5, -9.0]], r: [1.05, 0.75, 0.5, 0.36, 0.28, 0.2], n: 5, k: 30, g: 0.05, lim: 0.5 },
    head(C) {
      const { M } = C, S = 1.3;
      const h = snoutHead(M, { S, O: add(C.n1, [0, 0.1, 0.15]), pitch: 0.3, skin, sq: 2.6, nz: 30, na: 26, faceK: 0.8,
        profile: [[-0.6, 0.02, 0.1, 0], [-0.5, 0.35, 0.4, -0.35], [-0.2, 0.55, 0.55, -0.5], [0.15, 0.58, 0.55, -0.52], [0.45, 0.48, 0.42, -0.48], [0.8, 0.36, 0.26, -0.42], [1.2, 0.32, 0.22, -0.38], [1.5, 0.34, 0.28, -0.36], [1.68, 0.26, 0.2, -0.32], [1.78, 0.1, 0.05, -0.24], [1.8, 0.01, -0.08, -0.16]],
        shape(z, a, x, y) { x *= 1 + gauss(z - 0.25, 0.2) * gauss(y - 0.35, 0.12) * 0.12; return [x, y]; },
        mouth: { z: 0.35, y: -0.2, smile: 0.1, smileL: 0.6, open: 0.55, fangs: 1, nT: 16, th: 0.12, tw: 0.045, tFrom: 0.3, sizeAt: f => (Math.abs(f - 0.3) < 0.06 ? 1.6 : 0.8), lipCol: '#c01848', lipK: 0.9, cr: 0.3, mw: 0.3, roof: 0.1 },
        hinge: [0, -0.15, -0.1],
        eye: { x: 0.36, y: 0.22, z: 0.42, r: 0.16, out: 0.75, up: 0.1, iris: '#3aa060', iris2: '#e0d060', au: 0.55, al: 0.42, tilt: 0.15, lidCol: '#7a4aa0', lashes: 0.8, nl: 6 },
        brows: { col: deep, kind: 'scales', th: 0.35, y: 1.3, arch: 0.2, slope: 0.2 }, nose: [0, 0.2, 1.55],
        paint: (p, n, b) => mix(mix(b, col(deep), ss(0.4, 1, n[1]) * 0.5), bel, ss(-0.3, -0.7, n[1])), neckW: p => [M.w('neck2'), ss(-0.2, -0.6, p[2]) * 0.5], k: { tongue: 2 } });
      nostrils(h, 1.58, 0.6, 0.07);
      M.use(horn, 'head');
      for (const k of [1, -1]) {
        spike(M, h.W([0.3 * k, 0.4, -0.2]), h.Wd([0.5 * k, 0.6, -1]), 1.3, 0.13, h.Wd([0.1 * k, 0.35, 0]));
        spike(M, h.W([0.48 * k, 0.15, -0.3]), h.Wd([0.9 * k, 0.3, -1]), 0.9, 0.1, h.Wd([0, 0.2, 0]));
        spike(M, h.W([0.5 * k, -0.1, -0.3]), h.Wd([1 * k, -0.1, -1]), 0.6, 0.08, h.Wd([0, 0.1, 0]));
      }
      spike(M, h.W([0, 0.25, 1.45]), h.Wd([0, 1, -0.3]), 0.25, 0.08);
      // frill ears
      for (const [s, k] of [['L', 1], ['R', -1]]) ear(M, s, h.W([0.45 * k, 0.0, -0.25]), h.Wd([0.8 * k, 0.1, -1]), { len: 0.9, w: 0.35, th: 0.03, mat: mem, inner: '#d8707a', face: h.Wd([0.3 * k, 0.3, 1]), cup: 0.3, shape: t => (1 - t * 0.9) * (0.8 + 0.2 * Math.cos(t * 18)) });
      return { ...h, top: h.W([0, 0.7, 0]), faceC: h.W([0, 0, 0.7]) };
    },
    dress(C) {
      const { M, sc } = C, wf = bodyW(C);
      batWing(M, [0.8, 4.1, 0.8], 7.5, { bone: skin, mem, edge: deep, claw: horn, anchor: [1.0, 3.2, -1.2], chord: 4.2 });
      M.use(horn);
      const spineP = [C.n1, C.n2, C.n0, C.chest, C.mid, C.hip, ...C.tail.P.slice(1)];
      const n = M.seg(20, 10);
      for (let i = 1; i < n; i++) { const t = i / n, o = spline(spineP, t * 0.95), tg = norm(sub(spline(spineP, t * 0.95 + 0.02), spline(spineP, t * 0.95 - 0.02))), up = norm(cross([1, 0, 0], tg));
        const p = outS(sc, o, up, 3), L = 0.25 + 0.45 * Math.sin(t * PI); spike(M, p, add(up, mul(tg, 0.4)), L, L * 0.3, mul(tg, 0.3), t > 0.55 ? C.tail.wf(o) : wf(p)); }
      const tp = C.tail.at(0.97), td = norm(sub(C.tail.at(1), C.tail.at(0.9))); M.use(mat('scales', deep, { scale: 2 }), 'tail5');
      M.tube([tp, madd(tp, td, 1.3)], t => { const q = Math.sin(clamp(t * 1.3) * PI * 0.5) * (1 - ss(0.35, 1, t)) * 0.6 + 0.12 * (1 - t); return [q + 0.01, 0.12 * (1 - t) + 0.01]; }, { nu: 8, nv: 8 });
      if (c.is('netted')) {
        const iron = mat('metal', '#5a5c62', { rough: 0.5 }); M.use(iron);
        const net = (u, v) => { const z = lerp(-3.6, 2.8, v), a = lerp(-2.2, 2.2, u), y = lerp(2.6, 3.3, v); const aa = clamp(a, -1.6, 1.6); let p = outS(sc, [0, y - 0.2, clamp(z, -2.4, 2.0)], [Math.sin(aa), Math.cos(aa), 0], 4, 0.12); if (Math.abs(a) > 1.6) p = [p[0] * 1.05, p[1] - (Math.abs(a) - 1.6) * 3, p[2]]; p[2] = z; return p; };
        const nw = p => wf([p[0] * 0.8, Math.max(p[1], 2), p[2]]);
        for (let i = 0; i <= 10; i++) M.tube(t => net(i / 10, t), 0.04, { nu: 4, nv: 12, w: (t, a, p) => nw(p) });
        for (let j = 0; j <= 10; j++) M.tube(t => net(t, j / 10), 0.04, { nu: 4, nv: 14, w: (t, a, p) => nw(p) });
      }
      C.D.seat = outS(sc, mix(C.n0, C.chest, 0.3), [0, 1, -0.3], 3); C.D.seatBone = 'chest';
    },
    style: { cadence: 2.2, stride: 1.1, wag: 0.15 },
    info: { eye: [0.75, 0.45, 0.7, 1], flapHz: 1.1, flapA: 0.5, lift: 0, noGraze: 1, sitA: 0.35, sitDrop: 0.3, tailK: 0.5, tailUpK: 0.4, extent: 13, family: 'dragon', wingScale: 0.75, sss: '#ff6040', earK: 0.5, pawK: 0.7 },
  }, c.q);
}

// ------------------------------------------------------------------ Dronkeys
export function dronkey(c) {
  const V = { coco: ['#8a6a58', '#c8a088', '#7a3a40', '#5a2a1a'], peanut: ['#a08060', '#dcc0a0', '#8a4a3a', '#3a2a20'], bananas: ['#9a7a50', '#e0c890', '#a05a40', '#6a3a1a'] }[c.costume] || ['#8a6a58', '#c8a088', '#7a3a40', '#5a2a1a'];
  const H = 0.7, skin = fur(V[0], 0.8, { wear: 0 }), pale = col(V[1]), mem = mat('leather', V[2], { scale: 10, sss: 0.8, wear: 0, bump: 0.4 }), maneM = hairM(V[3], 0.8);
  return quad({
    H, len: 0.26, h: 0.3, hipH: 0.26, w: 0.13, d: 0.14, bellyW: 1.15, bellyD: 1.1, bellyDrop: 0.02, rumpW: 1.05, legR: 0.05, lowR: 0.7, kneeR: 0.85, legX: 0.085, footH: 0.035, k: 0.06,
    front: { drop: 0.4, bend: -0.05 }, hind: { bend: -0.12, thick: 1.4, deep: 1.8 },
    neck: { len: 0.15, ang: 1.2, r0: 0.09, r1: 0.075, at: [0, 0.05, 0.07] }, skin, tris: 3000, headR: 0.13, faceSize: 0.18,
    foot: { type: 'hoof', col: '#3a2a24', r: 0.042 },
    paint: (p, n, b) => mix(b, pale, Math.max(ss(-0.1, -0.6, n[1]), ss(0.3, 0.8, n[2]) * ss(0.1, 0.04, Math.abs(p[0]))) * 0.9),
    tail: { sculpt: 1, pts: [[0, 0.24, -0.22], [0, 0.18, -0.36], [0, 0.14, -0.5], [0, 0.18, -0.62]], r: [0.08, 0.05, 0.03, 0.015], n: 3 },
    head(C) {
      const { M } = C, S = 0.13;
      const h = snoutHead(M, { S, O: add(C.n1, [0, 0.05, 0.02]), pitch: 0.1, skin, nz: 24, na: 22, nj: 10,
        profile: [[-0.8, 0.02, 0.05, -0.05], [-0.7, 0.45, 0.5, -0.45], [-0.35, 0.72, 0.75, -0.68], [0.05, 0.78, 0.78, -0.72], [0.4, 0.68, 0.62, -0.68], [0.7, 0.52, 0.35, -0.62], [1.0, 0.52, 0.3, -0.6], [1.25, 0.5, 0.28, -0.56], [1.42, 0.35, 0.15, -0.46], [1.5, 0.01, -0.15, -0.25]],
        mouth: { z: 0.6, y: -0.3, smile: 0.12, smileL: 0.4, open: 0.5, th: 0.1, nT: 4, cr: 0.3, mw: 0.35, under: 0.06 }, hinge: [0, -0.2, 0.1],
        eye: { x: 0.36, y: 0.22, z: 0.55, r: 0.25, out: 0.4, up: 0.08, iris: '#5a3418', iris2: '#c09050', au: 0.75, al: 0.55, lashes: c.is('coco') ? 0.4 : 0 },
        brows: { col: V[3], th: 0.22 }, nose: [0, 0.15, 1.3], paint: (p, n, b) => mix(b, pale, ss(0.75, 1.05, p[2]) * 0.9), k: { tongue: 2.5 } });
      nostrils(h, 1.32, 0.7, 0.08);
      for (const [s, k] of [['L', 1], ['R', -1]]) ear(M, s, h.W([0.4 * k, 0.6, -0.2]), [0.55 * k, 1, -0.15], { len: 0.22, w: 0.05, mat: skin, inner: '#c8a0a0', bend: [0.25 * k, -0.15, 0], k: 70, col: v => mix(col(V[0]), col(V[3]), ss(0.7, 1, v)) });
      M.use(maneM, 'head'); tuft(M, h.W([0, 0.72, 0]), [0, 1, 0.3], 0.1, 0.03, { n: 9, spread: 0.6, grav: [0, -0.2, 0.2] });
      return { ...h, top: h.W([0, 0.85, 0]), faceC: h.W([0, 0, 0.5]) };
    },
    dress(C) {
      const { M, sc } = C, wf = bodyW(C);
      batWing(M, [0.08, 0.4, 0.06], 0.5, { bone: skin, mem, edge: V[3], anchor: [0.1, 0.32, -0.12], r: 0.014 });
      M.use(maneM); for (let i = 0; i < 6; i++) { const o = i < 2 ? mix(C.n1, C.n0, i / 2) : i < 4 ? mix(C.chest, C.hip, (i - 2) / 2) : C.tail.at((i - 3) / 3.5); const p = outS(sc, o, [0, 1, i < 2 ? -0.8 : 0], 0.5); spike(M, p, [0, 1, -0.6], 0.05, 0.018, [0, 0, -0.2], wf(p)); }
      M.use(mem, 'tail3'); M.ball(C.tail.at(1), [0.04, 0.012, 0.05], { nu: 8, nv: 4 });
    },
    style: { wag: 0.8, lift: 1.4, gesture: 1.3 },
    info: { eye: [0.68, 0.6, 0, 1], flapHz: 5, flapA: 0.8, flyRun: 1, lift: 0.8, noGraze: 1, rest: { sm: 0.6, jaw: 0.15 }, sitA: 0.7, sitDrop: 0.45, wingScale: 0.8, furLen: 0.006, family: 'dragon' },
  }, c.q);
}

// ------------------------------------------------------------------ frogs
export function frog(c) {
  const king = c.id === 'harold', H = c.H, u = H / 0.3;
  const base = king ? '#7c7a3c' : '#4f8a2e', pale = col(king ? '#b8ac78' : '#c8d890'), dark = col(king ? '#5a5428' : '#2e5a1e');
  const skin = mat('skin', base, { rough: 0.38, scale: 60, bump: 0.6, sss: 0.6 });
  const U = (x, y, z) => [x * u, y * u, z * u];
  const paint = (p, n, b) => { let k = mix(b, dark, ss(0.1, 0.4, noise(p[0] / u * 30, p[1] / u * 30, p[2] / u * 30)) * 0.6); return mix(k, pale, Math.max(ss(-0.1, -0.6, n[1]), ss(0.4, 0.9, n[2]) * 0.8)); };
  return quad({
    H, len: 0.1 * u, h: 0.14 * u, hipH: 0.09 * u, w: 0.085 * u, d: 0.075 * u, bellyW: 1.15, bellyD: 1.15, bellyDrop: 0.01 * u, chestL: 0.6, rumpL: 0.6,
    legR: 0.022 * u, lowR: 0.7, kneeR: 0.9, legX: 0.06 * u, footH: 0.012 * u, k: 0.03 * u,
    front: { drop: 0.3, z: 0.02 * u, fz: 0.03 * u, splay: 1.2, bend: -0.15, r: 0.8 }, hind: { drop: 0.1, knee: [0.1 * u, 0.07 * u], fz: 0.0, splay: 1.5, r: 1.3, thick: 1.2, deep: 1.4 },
    neck: { len: 0.04 * u, ang: 1.0, r0: 0.07 * u, r1: 0.065 * u, at: U(0, 0.02, 0.03) }, skin, tris: 3000, headR: 0.08 * u, faceSize: 0.11 * u, paint,
    foot: { type: 'none' },
    head(C) {
      const { M } = C, S = 0.085 * u;
      const h = snoutHead(M, { S, O: add(C.n1, U(0, 0.03, 0.0)), pitch: 0.05, skin, sq: 2.3, nz: 22, na: 24, nj: 10,
        profile: [[-0.9, 0.02, 0.05, -0.05], [-0.8, 0.5, 0.4, -0.45], [-0.4, 0.9, 0.6, -0.65], [0.1, 1.05, 0.62, -0.7], [0.55, 1.0, 0.5, -0.65], [0.9, 0.8, 0.3, -0.55], [1.15, 0.45, 0.1, -0.4], [1.25, 0.01, -0.12, -0.2]],
        mouth: { z: 0.0, y: -0.2, smile: king ? -0.06 : 0.08, smileL: 0.6, open: 0.55, teeth: false, cr: 0.4, mw: 0.6, roof: 0.15, tipR: 0.3, under: 0.03, lipCol: king ? '#5a4a28' : '#2e4a1e', lipK: 0.7, throat: 0.25, back: 0.4 },
        hinge: [0, -0.1, -0.5],
        eye: { x: 0.5, y: 0.5, z: 0.35, r: 0.3, out: 0.35, up: 0.1, iris: king ? '#6a5a30' : '#c8a020', iris2: '#f0d080', au: king ? 0.4 : 0.7, al: 0.5 },
        brows: king ? { col: '#b8b4a8', th: 0.3, y: 1.25, arch: 0.2, slope: -0.2 } : undefined,
        shape(z, a, x, y) { const b = gauss(z - 0.35, 0.3) * gauss(Math.abs(x) - 0.5, 0.25); if (y > 0) y += b * 0.25; return [x, y]; },
        paint: (p, n, b) => mix(mix(b, dark, ss(0.1, 0.4, noise(p[0] * 2.5, p[1] * 2.5, p[2] * 2.5)) * 0.5), pale, ss(-0.25, -0.45, p[1])),
        k: { tongueLen: 4, mouth: 0.5 }, neckW: p => [M.w('neck2'), ss(-0.3, -0.9, p[2]) * 0.6] });
      nostrils(h, 1.05, 0.4, 0.04, '#2a2a14');
      if (king) { // crown and a few white whiskers of hair
        const g = mat('metal', '#e0b040', { rough: 0.3 }); M.use(g, 'head'); const at = h.W([0, 0.55, -0.15]), r = 0.36 * S;
        M.lathe([[r, 0], [r * 1.05, r * 0.5], [r * 1.15, r * 0.9], [r * 1.05, r * 0.9], [r * 0.95, r * 0.3]], { at, nu: 20, warp: (q, a, v) => [q[0], q[1] + (v > 0.4 && v < 0.8 ? Math.max(0, Math.cos(a * 5)) * r * 0.6 : 0), q[2]] });
        M.use(mat('gem', '#c01830'), 'head'); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; M.ball(add(at, [Math.sin(a) * r * 1.05, r * 0.3, Math.cos(a) * r * 1.05]), r * 0.14, { nu: 6, nv: 4 }); }
        M.use(mat('hair', '#c8c4b8', { scale: 80 }), 'head'); for (const k of [1, -1]) tuft(M, h.W([0.85 * k, 0.25, -0.3]), [k, -0.2, -0.5], 0.4 * S, 0.08 * S, { n: 5, spread: 0.5 });
      }
      return { ...h, top: h.W([0, 0.8, 0]), faceC: h.W([0, 0.1, 0.4]) };
    },
    dress(C) {
      const { M } = C;
      for (const key in C.legs) { const p = C.legs[key][2], f = key[0] === 'F', k = key[1] === 'L' ? 1 : -1; M.use(skin, (f ? 'frontFoot' : 'backFoot') + key[1]);
        M.ball(p, 0.016 * u, { nu: 8, nv: 5 });
        for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.45 + 0.3 * k, L = (f ? 0.04 : 0.07) * u * (i === 1 || i === 2 ? 1.15 : 0.9), e = [p[0] + Math.sin(a) * L, 0.006 * u, p[2] + Math.cos(a) * L];
          M.tube([p, e], [0.008 * u, 0.005 * u], { nu: 5, nv: 2 }); M.ball(e, 0.008 * u, { nu: 6, nv: 4 }); } }
    },
    style: { cadence: 3, stride: 1.6 },
    info: { eye: [0.75, king ? 0.5 : 0.45, 0, 0.8], hop: 1, noGraze: 1, sitA: 0.25, sitDrop: 0.15, sitZ: 0.1, sss: '#c0d060', rest: king ? { lid: 0.25, bi: 0.3, sm: -0.2 } : { sm: 0.4 }, family: 'frog', bend: [[0.5, 0, -1], [0.8, 0.3, 1]], extent: H * 1.3 },
  }, c.q);
}

// ------------------------------------------------------------------ birds
export function bird(c) {
  const kind = c.costume, V = { bluebird: ['#3a6ac8', '#d88a50', '#2a4a90', '#e0a030'], gull: ['#eeeeea', '#f4f4f0', '#8a9098', '#e8b020'], owl: ['#7a5a3a', '#c8b090', '#5a4028', '#3a3028'] }[kind] || ['#3a6ac8', '#d88a50', '#2a4a90', '#e0a030'];
  const owl = kind === 'owl', gull = kind === 'gull', H = 0.2;
  const M = new Model(c.q), fe = mat('feather', V[0], { scale: 60, wear: 0 }), wm = mat('feather', V[2], { scale: 50, wear: 0 }), beak = mat('horn', V[3], { scale: 50 });
  const hip = [0, 0.075, -0.01], ch = [0, 0.1, 0.015], hd = [0, owl ? 0.135 : 0.14, owl ? 0.01 : 0.035];
  M.bone('hips', null, hip); M.bone('spine', 'hips', mix(hip, ch, 0.5)); M.bone('chest', 'spine', ch); M.bone('neck', 'chest', mix(ch, hd, 0.5)); M.bone('head', 'neck', hd);
  const sc = new Sculpt(), br = owl ? 0.055 : 0.042;
  sc.ell([0, 0.085, 0], [br, br * 1.05, gull ? 0.07 : owl ? 0.055 : 0.052], { bone: 'spine', k: 0.02, rot: [owl ? -1.0 : -0.5, 0, 0] });
  sc.ell([0, 0.1, 0.02], br * 0.85, { bone: 'chest', k: 0.02 });
  const hc = add(hd, [0, 0.012, 0.005]), hr = owl ? 0.048 : 0.032;
  sc.ell(hc, [hr * (owl ? 1.15 : 1), hr, hr], { bone: 'head', k: 0.015 });
  const pale = col(V[1]);
  sculptMesh(M, sc, { cell: 0.006, tris: 1400, mat: fe, soft: 0.015, paint: (p, n, b) => { let k = mix(b, pale, ss(0.0, 0.5, n[2] - n[1] * 0.6) * (p[1] < hd[1] - 0.005 || gull ? 1 : 0)); if (owl) { k = mix(k, pale, ss(0.3, 0.6, n[2]) * (p[1] > hd[1] - 0.03 ? 1 : 0)); k = shade(k, 0.85 + 0.3 * noise(p[0] * 150, p[1] * 150, p[2] * 150)); } return k; } });
  const info = M.info.face = { S: hr, eyes: [], k: { big: 0.3 } };
  const er = owl ? 0.017 : 0.0085;
  for (const [s, k] of [['L', 1], ['R', -1]]) addEye(M, info, { c: add(hc, owl ? [0.022 * k, 0.005, 0.036] : [0.022 * k, 0.008, 0.016]), r: er, dir: owl ? [0.15 * k, 0, 1] : [0.9 * k, 0.1, 1], side: s, skin: fe, iris: owl ? '#e0a020' : '#1a1210', iris2: owl ? '#ffe080' : '#4a3020', au: 0.9, al: 0.8, lidCol: owl ? V[1] : undefined });
  // beak
  const b0 = add(hc, [0, owl ? -0.012 : -0.004, hr * 0.85]), bl = gull ? 0.045 : owl ? 0.02 : 0.022, bw = owl ? 0.009 : 0.01;
  M.bone('jaw', 'head', b0); info.jaw = b0; info.mouth = { c: add(b0, [0, 0, bl]), w: bw, open: 0.5 };
  M.use(beak, 'head'); M.tube([add(b0, [0, 0.003, -0.005]), add(b0, [0, 0.004, bl * 0.5]), add(b0, [0, owl ? -0.012 : -0.001, bl])], t => [bw * (1 - t) + 0.0008, bw * 0.7 * (1 - t) + 0.0008], { nu: 8, nv: 4 });
  M.use(beak, 'jaw'); M.tube([add(b0, [0, -0.003, -0.005]), add(b0, [0, -0.005, bl * 0.85])], t => [bw * 0.85 * (1 - t) + 0.0008, bw * 0.45 * (1 - t) + 0.0008], { nu: 6, nv: 2 });
  if (owl) for (const [s, k] of [['L', 1], ['R', -1]]) ear(M, s, add(hc, [0.03 * k, 0.035, 0]), [0.6 * k, 1, 0], { len: 0.03, w: 0.012, mat: fe, inner: V[2], shape: t => 1 - t * 0.95 });
  // tail
  const T = tail(M, [[0, 0.07, -0.04], [0, 0.06, -0.08], [0, 0.05, -0.12]], null, null, { n: 3, k: 80 });
  M.use(wm, 'tail1'); for (let i = -2; i <= 2; i++) M.tube([[i * 0.004, 0.072, -0.035], [i * 0.014, owl ? 0.03 : 0.05, -0.04 - (gull ? 0.08 : owl ? 0.05 : 0.08)]], t => [0.011 * (1 - t * 0.5) + 0.001, 0.002], { nu: 6, nv: 3, w: t => T.wf(T.at(t * 0.6)) });
  // legs
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    const a = [0.018 * k, 0.06, 0], b = [0.018 * k, 0.032, -0.008], f = [0.018 * k, 0.006, 0.0];
    M.bone('backUpper' + s, 'hips', a); M.bone('backLower' + s, 'backUpper' + s, b); M.bone('backFoot' + s, 'backLower' + s, f);
    M.use(fe, 'backUpper' + s); M.tube([a, b], [0.014, 0.006], { nu: 6, nv: 2 });
    M.use(beak, 'backLower' + s); M.tube([b, f], 0.0035, { nu: 5, nv: 1 });
    M.use(beak, 'backFoot' + s); for (const d of [-0.5, 0, 0.5, PI]) M.tube([f, [f[0] + Math.sin(d) * 0.022, 0.002, f[2] + Math.cos(d) * (d > 3 ? 0.014 : 0.022)]], [0.003, 0.0015], { nu: 4, nv: 1 });
    // wing
    const span = gull ? 0.24 : owl ? 0.2 : 0.15, r0 = [br * 0.8 * k, 0.105, 0.015], P = t => [r0[0] + k * span * t, r0[1] + Math.sin(t * PI) * 0.01, r0[2] - t * t * span * 0.25];
    const ids = [0, 0.35, 0.65].map((t, i) => M.bone(`wing${i + 1}${s}`, i ? `wing${i}${s}` : 'chest', P(t)));
    M.use(wm);
    const chord = t => span * (0.5 - 0.1 * t) * Math.sqrt(Math.max(0, 1 - t ** 3)) + 0.004;
    M.tube(t => P(t), t => { const q = chord(t) * 0.5; return [q, 0.007 * (1 - t * 0.8)]; }, { nu: 8, nv: 10, up: [0, 1, 0], warp: (p, an, t) => [p[0], p[1], p[2] - chord(t) * 0.35], shape: (an, t) => 1 + (Math.cos(an) * k < 0 ? 0.06 * Math.sin(t * 50) : 0),
      w: t => chainW(ids, t < 0.35 ? t / 0.35 : t < 0.65 ? 1 + (t - 0.35) / 0.3 : 2 + (t - 0.65) / 0.35), c: (t, an) => mix(col(V[0]), col(V[2]), ss(0.1, 0.6, t) + (gull && t > 0.8 ? 0 : 0)) });
  }
  for (const n of ['handR', 'handL', 'mouth']) M.socket(n, 'head', info.mouth.c);
  M.socket('head', 'head', add(hc, [0, hr, 0])); for (const n of ['seat', 'carry', 'back']) M.socket(n, 'spine', [0, 0.13, 0]); M.socket('chest', 'chest', [0, 0.1, 0.05]);
  Object.assign(M.info, { rig: 'quad', family: 'bird', height: H, legLen: 0.06, bodyLen: 0.04, girth: br, girthC: hip, depth: 0.04, headR: hr, eyeY: hc[1], eyeZ: hc[2], faceC: hc, faceSize: hr * 1.6, extent: 0.26,
    eye: owl ? [0.85, 0.55, 0, 1] : [0.9, 0.8, 0, 0.3], hop: !gull, flapHz: gull ? 3 : owl ? 3.5 : 8, flapA: 0.9, flyRun: 1, lift: 0.5, wingFold: [1.5, -0.35, 1.4, 0.1, 0.2], wingScale: 0.55, noSit: 1, sitA: 0, sitDrop: 0.3, noPaws: 1, fidgets: ['_look', '_qshake', '_qgraze'], graze: 1.0, tailK: 0.5, flyPitch: 0.3 });
  return M;
}
