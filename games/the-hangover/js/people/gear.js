// Things worn over any outfit: glasses, shades, bags, the baby carrier, cuffs, rings, wristbands, hoods.
// Each is fitted to the measured body and head, and all of one figure's gear is drawn as a single skinned mesh.
import * as THREE from '../../vendor/three.js';
import { B, SIDE, clamp, mix, smooth } from './rig.js';
import { KIND } from './shade.js';

// ------------------------------------------------------------------ palette
const PAL = {
  black: ['#141416', 'gloss', 0.3], dark: ['#1d1e22', 'cloth', 0.85], grey: ['#55585e', 'cloth', 0.85], navy: ['#1c2434', 'cloth', 0.85],
  tort: ['#2a1a12', 'gloss', 0.3], gold: ['#d8b060', 'metal', 0.28], silver: ['#c4c6c8', 'metal', 0.3], steel: ['#9a9ea4', 'metal', 0.35],
  lens: ['#1c1612', 'glass', 0.08], lensBrown: ['#4a2c14', 'glass', 0.08], lensGreen: ['#1e2a20', 'glass', 0.08], lensBlue: ['#2a3444', 'glass', 0.08],
  leather: ['#6e4426', 'leather', 0.5], leather2: ['#55321c', 'leather', 0.55], brass: ['#b08a48', 'metal', 0.35],
  white: ['#ecebe6', 'cloth', 0.8], band: ['#f2f2ee', 'gloss', 0.45], blue: ['#3a6ab0', 'gloss', 0.5], tape: ['#e2d6c0', 'cloth', 0.7],
  sack: ['#8a7656', 'knit', 0.95], sack2: ['#6e5c42', 'knit', 0.95], rope: ['#b8a078', 'cloth', 0.9],
  red: ['#8a2028', 'gloss', 0.3], canvas: ['#6a6450', 'cloth', 0.9], strap: ['#2a2c30', 'cloth', 0.8],
};
const NAMES = Object.keys(PAL), PN = 8;
let pal = null;
export function palette() {
  if (pal) return pal;
  const S = 4, W = PN * S, c = new Uint8Array(W * W * 4), n = new Uint8Array(W * W * 4);
  NAMES.forEach((k, i) => {
    const [hex, , r] = PAL[k], v = parseInt(hex.slice(1), 16);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const o = ((Math.floor(i / PN) * S + y) * W + (i % PN) * S + x) * 4;
      c.set([v >> 16, (v >> 8) & 255, v & 255, 255], o); n.set([128, 128, r * 255, 255], o);
    }
  });
  const mk = (d, srgb) => { const t = new THREE.DataTexture(d, W, W); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
  return (pal = { map: mk(c, true), nrm: mk(n, false) });
}

// ------------------------------------------------------------------ builder
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler();
class Kit {
  constructor() { this.p = []; this.n = []; this.uv = []; this.j = []; this.w = []; this.m = []; this.i = []; this.count = 0; this.skin = [[B.head, 1]]; this.col = 'black'; }
  use(col, skin) { if (col) this.col = col; if (skin !== undefined) this.skin = typeof skin === 'number' ? [[skin, 1]] : skin; return this; }
  vert(x, y, z, nx, ny, nz) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz);
    const id = NAMES.indexOf(this.col); this.uv.push(((id % PN) + 0.5) / PN, (Math.floor(id / PN) + 0.5) / PN);
    const s = typeof this.skin === 'function' ? this.skin(x, y, z) : this.skin; let tot = 0; for (const e of s) tot += e[1];
    let acc = 0; const w = [0, 0, 0, 0], j = [0, 0, 0, 0];
    for (let k = 0; k < 4 && k < s.length; k++) { j[k] = s[k][0]; w[k] = Math.round((s[k][1] / tot) * 255); acc += w[k]; }
    w[0] += 255 - acc; this.j.push(...j); this.w.push(...w); this.m.push(KIND[PAL[this.col][1]], 235, 0, 0);
    return this.count++;
  }
  // A sheet through rows of points. closed joins the last column to the first.
  grid(G, closed = false, two = false, flip = false) {
    const R = G.length, C = G[0].length, at = (r, c) => G[clamp(r, 0, R - 1)][closed ? (c + C) % C : clamp(c, 0, C - 1)];
    const N = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const a = at(r, c - 1), b = at(r, c + 1), d = at(r - 1, c), e = at(r + 1, c);
      _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _b.set(e[0] - d[0], e[1] - d[1], e[2] - d[2]); _n.crossVectors(_b, _a);
      if (_n.lengthSq() < 1e-16) _n.set(0, 1, 0); _n.normalize(); if (flip) _n.negate(); N.push([_n.x, _n.y, _n.z]);
    }
    const side = sg => {
      const o = this.count;
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const p = G[r][c], n = N[r * C + c]; this.vert(p[0], p[1], p[2], n[0] * sg, n[1] * sg, n[2] * sg); }
      const CC = closed ? C : C - 1, f = flip !== sg < 0;
      for (let r = 0; r < R - 1; r++) for (let c = 0; c < CC; c++) {
        const a = o + r * C + c, b = o + r * C + ((c + 1) % C), d = a + C, e = b + C;
        if (f) this.i.push(a, b, e, a, e, d); else this.i.push(a, d, e, a, e, b);
      }
    };
    side(1); if (two) side(-1);
    return this;
  }
  // A sheet whose faces point away from centre c.
  hull(G, c, closed = true, two = false) {
    const R = G.length, C = G[0].length; let s = 0;
    for (let i = 0; i < C - 1; i++) { const rr = Math.min(R - 2, Math.floor(R / 2)), P = G[rr][i], Q = G[rr][i + 1], D = G[rr + 1][i]; _a.set(Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]); _b.set(D[0] - P[0], D[1] - P[1], D[2] - P[2]); _n.crossVectors(_b, _a); s += _n.x * (P[0] - c[0]) + _n.y * (P[1] - c[1]) + _n.z * (P[2] - c[2]); }
    return this.grid(G, closed, two, s < 0);
  }
  // Rounded box.
  box(c, r, round = 0.3, rot = null, seg = 12) {
    const G = [], rows = Math.max(6, seg >> 1), f = v => Math.sign(v) * Math.abs(v) ** round;
    if (rot) _m.makeRotationFromEuler(_e.set(rot[0], rot[1], rot[2]));
    for (let i = 0; i <= rows; i++) {
      const th = (i / rows) * Math.PI, row = [];
      for (let j = 0; j < seg; j++) {
        const ph = (j / seg) * Math.PI * 2;
        _c.set(f(Math.sin(th)) * f(Math.sin(ph)) * r[0], f(Math.cos(th)) * r[1], f(Math.sin(th)) * f(Math.cos(ph)) * r[2]);
        if (rot) _c.applyMatrix4(_m);
        row.push([c[0] + _c.x, c[1] + _c.y, c[2] + _c.z]);
      }
      G.push(row);
    }
    return this.hull(G, c);
  }
  // Tube along points. With `up` (the surface normal) and flat < 1 it becomes a strap lying on that surface.
  tube(P, rad, seg = 6, closed = false, flat = 1, up = null) {
    const n = P.length, G = [], T = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(), prev = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = P[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = P[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], p = P[i];
      T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const ref = up ? (typeof up === 'function' ? up(p, i) : up) : null;
      if (ref) { U.set(ref[0], ref[1], ref[2]); U.addScaledVector(T, -U.dot(T)); if (flat !== 1) U.cross(T); U.normalize(); }
      else if (i === 0) { U.set(0, 1, 0); if (Math.abs(T.y) > 0.9) U.set(1, 0, 0); U.cross(T).normalize(); }
      else { U.copy(prev).addScaledVector(T, -prev.dot(T)).normalize(); }
      prev.copy(U); W.crossVectors(T, U);
      const r = typeof rad === 'function' ? rad(i / (n - 1)) : rad, row = [];
      for (let j = 0; j < seg; j++) { const t = (j / seg) * Math.PI * 2, x = Math.cos(t) * r, y = Math.sin(t) * r * flat; row.push([p[0] + U.x * x + W.x * y, p[1] + U.y * x + W.y * y, p[2] + U.z * x + W.z * y]); }
      G.push(row);
    }
    if (closed) G.push(G[0]);
    // winding: check against the first segment's centre
    const p = G[0][0], q = G[0][1], d = G[1][0]; _a.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); _b.set(d[0] - p[0], d[1] - p[1], d[2] - p[2]); _n.crossVectors(_b, _a);
    return this.grid(G, true, false, _n.x * (p[0] - P[0][0]) + _n.y * (p[1] - P[0][1]) + _n.z * (p[2] - P[0][2]) < 0);
  }
  // A flat lens filling an outline.
  disc(O, bulge = 0.002) {
    const c = [0, 0, 0]; for (const p of O) { c[0] += p[0] / O.length; c[1] += p[1] / O.length; c[2] += p[2] / O.length; }
    const mid = [c[0], c[1], c[2] + bulge];
    return this.grid([O.map(() => mid), O.map(p => [mix(c[0], p[0], 0.6), mix(c[1], p[1], 0.6), mix(c[2], p[2], 0.6) + bulge * 0.7]), O], true, true);
  }
  geometry() {
    if (!this.count) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.j, 4)); g.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(this.w, 4, true)); g.setAttribute('ppM', new THREE.Uint8BufferAttribute(this.m, 4, true));
    g.setIndex(this.i); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.5);
    return g;
  }
}
const curve = (pts, n = 16, closed = false) => new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed).getPoints(n).slice(0, closed ? n : n + 1).map(v => [v.x, v.y, v.z]);

// ------------------------------------------------------------------ fitting
function torso(F) {
  const J = F.J, cz = F.fit.shell?.cz || 0, ys = [B.hips, B.spine, B.chest, B.upperChest].map(b => J[b * 3 + 1]);
  const skin = (x, y) => {
    if (y <= ys[0]) return [[B.hips, 1]];
    for (let i = 0; i < 3; i++) if (y < ys[i + 1]) { const t = (y - ys[i]) / (ys[i + 1] - ys[i]); return [[i, 1 - t], [i + 1, t]]; }
    return [[B.upperChest, 1]];
  };
  // point on the dressed torso at angle a (0 front, +pi/2 the figure's left)
  const on = (a, y, pad = 0.008) => { const r = F.girth(y, a) + pad; return [Math.sin(a) * r, y, cz + Math.cos(a) * r]; };
  const out = p => { const x = p[0], z = p[2] - cz, l = Math.hypot(x, z) || 1; return [x / l, 0, z / l]; };
  const sh = F.fit.sh, shX = J[B.upperArmL * 3], shZ = J[B.upperArmL * 3 + 2];
  const top = x => { if (!sh) return J[B.upperArmL * 3 + 1] + 0.06; const f = clamp((Math.abs(x) - 0.04) / (shX - 0.04), 0, 1) * (sh.length - 1), i = Math.min(sh.length - 2, Math.floor(f)); return mix(sh[i], sh[i + 1], f - i); };
  // front or back surface at a given x
  const face = (x, y, sg, pad = 0.008) => { let a = 0; for (let i = 0; i < 4; i++) { const r = F.girth(y, sg > 0 ? a : Math.PI - a); a = Math.asin(clamp(x / r, -0.98, 0.98)); } const p = on(sg > 0 ? a : Math.PI - a, y, pad); return p; };
  return { skin, on, out, top, face, cz, shZ };
}

// ------------------------------------------------------------------ eyewear
// w, h half sizes; sq squareness; drop lowers the outer or inner bottom.
const STYLES = {
  rect: { w: 0.026, h: 0.017, sq: 0.4, r: 0.0026, frame: 'tort', lens: 'lens' },
  wire: { w: 0.024, h: 0.015, sq: 0.6, r: 0.0011, frame: 'silver', lens: 'lensGreen' },
  round: { w: 0.025, h: 0.024, sq: 1, r: 0.0013, frame: 'gold', lens: 'lensBrown' },
  aviator: { w: 0.029, h: 0.022, sq: 0.7, r: 0.0013, frame: 'gold', lens: 'lensBrown', drop: 0.012, bar: true },
  wayfarer: { w: 0.027, h: 0.02, sq: 0.5, r: 0.003, frame: 'black', lens: 'lens', drop: -0.004 },
  thick: { w: 0.026, h: 0.018, sq: 0.5, r: 0.0032, frame: 'black', lens: 'lens' },
  cat: { w: 0.026, h: 0.017, sq: 0.7, r: 0.0026, frame: 'red', lens: 'lens', lift: 0.008 },
  big: { w: 0.03, h: 0.025, sq: 0.75, r: 0.0028, frame: 'tort', lens: 'lensBrown' },
};
function eyewear(K, F, style, dark) {
  const H = F.head, k = H.k || 1, S = STYLES[style] || STYLES.rect, grow = dark && style === 'rect' ? 1.15 : 1;
  const ex = Math.max(H.eye[0], 0.03 * k) + 0.002, ey = H.eye[1] - 0.002 * k, z0 = Math.max(H.front + 0.004, H.bridge - 0.004);
  const w = S.w * k * grow, h = S.h * k * grow, f = v => Math.sign(v) * Math.abs(v) ** S.sq;
  const zAt = x => z0 - 0.012 * k * (Math.abs(x) / (0.07 * k)) ** 2;
  for (const sg of [1, -1]) {
    const O = [];
    for (let i = 0; i < 24; i++) {
      const t = (i / 24) * Math.PI * 2, u = f(Math.cos(t)), v = f(Math.sin(t));
      let y = v * h; if (S.drop && v < 0) y += S.drop * k * v * (0.5 - u * 0.5) * 1.2; if (S.lift && v > 0 && u > 0) y += S.lift * k * u * v;
      const x = sg * (ex + u * w); O.push([x, ey + y, zAt(x)]);
    }
    K.use(S.frame, B.head).tube(O, S.r * k, 5, true);
    if (dark) K.use(S.lens).disc(O, 0.003 * k);
    // temple arm back to the ear
    const ox = sg * (ex + w), tx = sg * Math.max(H.temple + 0.004, ex + w * 0.9), ear = [sg * (H.ear[0] + 0.002), H.ear[1] + 0.006, H.ear[2]];
    K.use(S.frame).tube(curve([[ox, ey + h * 0.5, zAt(ox)], [tx, ey + h * 0.5, z0 - 0.03 * k], [mix(tx, ear[0], 0.7), mix(ey + h * 0.5, ear[1], 0.6), mix(z0, ear[2], 0.6)], ear, [ear[0], ear[1] - 0.02 * k, ear[2] - 0.02 * k]], 10), Math.max(0.0012, S.r * 0.8) * k, 4);
  }
  const ix = ex - w;
  K.use(S.frame).tube(curve([[-ix, ey + h * 0.3, zAt(ix)], [0, ey + h * 0.55, Math.max(z0, H.bridge + 0.002)], [ix, ey + h * 0.3, zAt(ix)]], 6), S.r * k, 4);
  if (S.bar) K.tube([[-ex, ey + h * 0.95, zAt(ex)], [ex, ey + h * 0.95, zAt(ex)]], S.r * k, 4);
}

// ------------------------------------------------------------------ bags and carriers
function strapOver(T, F, sg, x, y0, y1 = y0, pad = 0.01) {
  const k = F.k, shY = F.J[B.upperArmL * 3 + 1], top = T.top(x) + pad;
  return [T.face(sg * x, y0, 1, pad), T.face(sg * x, mix(y0, shY, 0.6), 1, pad), T.face(sg * x, shY + 0.01, 1, pad), [sg * x, top - 0.012 * k, T.shZ + 0.05 * k], [sg * x, top, T.shZ], [sg * x, top - 0.012 * k, T.shZ - 0.05 * k], T.face(sg * x, shY + 0.01, -1, pad), T.face(sg * x, mix(y1, shY, 0.6), -1, pad), T.face(sg * x, y1, -1, pad)];
}

function satchel(K, F) {
  const T = torso(F), k = F.k, J = F.J, hip = F.hip, shY = J[B.upperArmL * 3 + 1], x = 0.11 * k, pad = 0.012;
  // over the left shoulder, across the chest to the right hip
  const yb = hip + 0.02 * k, a0 = -1.35, pts = [];
  const over = strapOver(T, F, 1, x, shY - 0.02, shY - 0.02, pad);
  const aF = 0.6, aB = Math.PI - 0.6;
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(T.on(mix(a0 + 0.15, aF, t), mix(yb + 0.08 * k, shY - 0.06 * k, t), pad + 0.006)); }
  pts.push(...over.slice(3, 6));
  for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(T.on(mix(aB, a0 + Math.PI * 2 - 0.15, t), mix(shY - 0.06 * k, yb + 0.08 * k, t), pad + 0.006)); }
  const up = p => { const o = T.out(p), hi = smooth(shY - 0.05, shY + 0.06, p[1]); return [o[0] * (1 - hi), hi, o[2] * (1 - hi)]; };
  K.use('leather2', T.skin).tube(curve(pts, 48), 0.022 * k, 6, false, 0.22, up);
  const c = T.on(a0, yb, 0.05 * k), rot = [0, a0, 0], sk = [[B.hips, 0.8], [B.spine, 0.2]];
  const off = (dx, dy, dz) => [c[0] + Math.cos(a0) * dx + Math.sin(a0) * dz, c[1] + dy, c[2] - Math.sin(a0) * dx + Math.cos(a0) * dz];
  K.use('leather', sk).box(c, [0.15 * k, 0.12 * k, 0.045 * k], 0.35, rot, 16);
  K.use('leather2').box(off(0, 0.04 * k, 0.012 * k), [0.155 * k, 0.085 * k, 0.042 * k], 0.35, rot, 16);
  for (const s of [-1, 1]) { K.use('leather2').box(off(s * 0.08 * k, -0.03 * k, 0.052 * k), [0.014 * k, 0.05 * k, 0.006], 0.4, rot, 8); K.use('brass').box(off(s * 0.08 * k, -0.035 * k, 0.058 * k), [0.018 * k, 0.014 * k, 0.005], 0.4, rot, 8); }
}

function carrier(K, F, at) {
  const T = torso(F), k = F.k, [, cy, cz] = at, sk = [[B.upperChest, 0.75], [B.chest, 0.25]], pad = 0.012;
  const front = T.face(0, cy + 0.2, 1, 0.01)[2];
  // shoulder straps and waist belt
  for (const sg of [1, -1]) {
    const pts = [[sg * 0.1, cy + 0.24, cz - 0.04], ...strapOver(T, F, sg, 0.11 * k, cy + 0.3, cy + 0.02, pad)];
    const up = p => { const o = T.out(p), hi = smooth(F.J[B.upperArmL * 3 + 1] - 0.05, F.J[B.upperArmL * 3 + 1] + 0.06, p[1]); return [o[0] * (1 - hi), hi, o[2] * (1 - hi)]; };
    K.use('navy', T.skin).tube(curve(pts, 28), 0.03, 6, false, 0.3, up);
    // side strap holding the pouch to the chest
    K.use('strap', sk).tube(curve([[sg * 0.13, cy + 0.16, cz + 0.06], [sg * 0.15, cy + 0.16, cz - 0.02], T.on(sg * 1.0, cy + 0.15, pad)], 8), 0.014, 6, false, 0.3, [sg, 0, 0]);
  }
  const belt = []; for (let i = 0; i < 32; i++) belt.push(T.on((i / 32) * Math.PI * 2, cy + 0.01, pad + 0.004));
  K.use('navy', T.skin).tube(belt, 0.03, 6, true, 0.2, T.out);
  // back panel against the chest
  K.use('navy', sk).box([0, cy + 0.16, Math.min(front + 0.02, cz - 0.08)], [0.13, 0.16, 0.02], 0.4, null, 12);
  // the pouch the baby sits in: a cupped seat with a front panel and openings for the legs
  const G = [], rows = 10, cols = 20;
  for (let r = 0; r <= rows; r++) {
    const t = r / rows, row = [];
    for (let c = 0; c <= cols; c++) {
      const u = c / cols * 2 - 1;
      // narrow at the crotch, wide at the chest
      const span = mix(0.9, 1.75, smooth(0.15, 0.6, t)), a = u * span;
      const rad = mix(0.03, 0.135, smooth(0, 0.35, t)) * mix(1, 0.95, smooth(0.7, 1, t));
      const y = cy - 0.03 + t * 0.3 - 0.03 * Math.abs(u) * t;
      row.push([Math.sin(a) * rad * 1.05, y, cz + Math.cos(a) * rad * 0.95 - 0.01]);
    }
    G.push(row);
  }
  K.use('navy', sk).grid(G, false, true);
  K.use('grey').tube(G[rows], 0.012, 6);
  K.use('grey').box([0, cy + 0.17, cz + 0.118], [0.06, 0.05, 0.012], 0.4, null, 10);
  K.use('navy').box([0, cy - 0.015, cz - 0.03], [0.07, 0.025, 0.09], 0.6, null, 10);
}

// ------------------------------------------------------------------ small things
function wrist(F, s, back = 0) {
  const w = F.fit.wrist || [F.J[B.handL * 3] - 0.02, F.J[B.handL * 3 + 1], F.J[B.handL * 3 + 2], 0.022, 0.03], sg = SIDE[s].sg;
  return { c: [sg * (w[0] - back), w[1], w[2]], ry: w[3], rz: w[4], bone: SIDE[s].twist };
}
function cuff(K, F, s, width, thick, col, back = 0) {
  const { c, ry, rz, bone } = wrist(F, s, back), G = [];
  for (const [dx, d] of [[-width / 2, -0.004], [-width / 2, thick], [width / 2, thick], [width / 2, -0.004]]) {
    const row = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; row.push([c[0] + dx, c[1] + Math.cos(a) * (ry + d), c[2] + Math.sin(a) * (rz + d)]); } G.push(row);
  }
  K.use(col, bone).hull(G, c);
  return { c, ry, rz, bone };
}
function ring(K, F) {
  const p = F.fit.ring; if (!p) return; const k = F.k, O = [];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; O.push([p[0], p[1] + Math.cos(a) * 0.0105 * k, p[2] + Math.sin(a) * 0.0105 * k]); }
  K.use('gold', B.middleL).tube(O, 0.0022 * k, 5, true);
}
function hood(K, F) {
  const H = F.head, k = H.k || 1, c = [0, H.skull[1] - 0.03 * k, H.skull[2] + 0.01], rx = Math.max(H.skullR[0], 0.08) + 0.035 + Math.min(H.vol || 0, 0.02), rz = Math.max(H.skullR[2], 0.1) + 0.04;
  const top = H.top + 0.03 + Math.min(H.vol || 0, 0.03), bot = H.chin[1] - 0.09 * k, G = [], rows = 14, cols = 28;
  for (let r = 0; r <= rows; r++) {
    const t = r / rows, row = [], y = mix(top, bot, t);
    const dome = Math.sqrt(Math.min(1, t / 0.3)), neck = mix(1, 0.62, smooth(0.62, 0.85, t)) + 0.25 * smooth(0.88, 1, t);
    for (let i = 0; i < cols; i++) {
      const a = (i / cols) * Math.PI * 2, fold = 1 + (0.03 + 0.08 * smooth(0.5, 0.9, t)) * Math.sin(a * 9 + t * 5) + 0.02 * Math.sin(a * 5 - t * 8);
      const s = dome * neck * fold; row.push([Math.sin(a) * rx * s, y + 0.006 * Math.sin(a * 7) * t, c[2] + Math.cos(a) * rz * s]);
    }
    G.push(row);
  }
  const sk = (x, y) => { const t = smooth(H.chin[1], H.chin[1] - 0.08, y); return [[B.head, 1 - t * 0.8], [B.neck, t * 0.8]]; };
  K.use('sack', sk).hull(G, c, true, true);
  const tie = G[12].map(p => [p[0] * 1.04, p[1], c[2] + (p[2] - c[2]) * 1.04]);
  K.use('rope', sk).tube(tie, 0.008, 6, true);
}
function bandage(K, F) {
  const H = F.head, k = H.k || 1, hat = H.hat, G = [];
  for (const [dy, d] of [[0.016, -0.01], [0.016, 0.006], [-0.016, 0.006], [-0.016, -0.01]]) {
    const row = []; for (let i = 0; i < 32; i++) { const f = i / 2, a = (i / 32) * Math.PI * 2, r = mix(hat.r[Math.floor(f) % 16], hat.r[(Math.floor(f) + 1) % 16], f % 1) + d; row.push([Math.sin(a) * r, hat.y - 0.012 * k + dy * k - Math.cos(a) * 0.006, H.skull[2] + Math.cos(a) * r]); } G.push(row);
  }
  K.use('white', B.head).hull(G, [0, hat.y - 0.012 * k, H.skull[2]]);
}

export const GEAR = ['glasses', 'shades', 'satchel', 'carrier', 'cuffs', 'ring', 'bracelet', 'hood', 'bandage'];

// want: { glasses: style, shades: style, satchel: 1, ... }
export function buildGear(F, want, chestAt) {
  const K = new Kit();
  if (want.hood) hood(K, F);
  else {
    if (want.shades) eyewear(K, F, want.shades, true); else if (want.glasses) eyewear(K, F, want.glasses, false);
    if (want.bandage) bandage(K, F);
  }
  if (want.satchel) satchel(K, F);
  if (want.carrier) carrier(K, F, chestAt);
  if (want.ring) ring(K, F);
  if (want.bracelet) { const w = cuff(K, F, 1, 0.022, 0.003, 'band', 0.004); K.use('blue', w.bone).box([w.c[0], w.c[1] + w.ry + 0.003, w.c[2]], [0.006, 0.002, 0.015], 0.4, null, 8); }
  if (want.cuffs) for (const s of [0, 1]) { const w = cuff(K, F, s, 0.012, 0.008, 'steel', 0.0); K.box([w.c[0], w.c[1] - w.ry - 0.015, w.c[2]], [0.006, 0.014, 0.012], 0.5, null, 8); }
  return K.geometry();
}
