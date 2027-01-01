// A collier, modelled in code and bound to a simple skeleton.
// Bind pose: standing, arms hanging, facing -z. +x is the figure's right.
import * as THREE from 'three';
import { Builder, L } from './build.js';
import { noise3 } from './noise.js';

export const DIM = { hip: 0.96, thigh: 0.44, shin: 0.43, ankle: 0.09, upper: 0.29, fore: 0.26, shW: 0.185, hipW: 0.095, shY: 1.43 };

// name, parent, world position in bind pose
const BONES = [
  ['root', null, [0, 0, 0]],
  ['hips', 'root', [0, DIM.hip, 0]],
  ['spine', 'hips', [0, 1.08, 0]],
  ['chest', 'spine', [0, 1.26, 0]],
  ['neck', 'chest', [0, 1.49, 0.01]],
  ['head', 'neck', [0, 1.555, 0.0]],
];
for (const [s, k] of [['L', -1], ['R', 1]]) {
  BONES.push(
    ['clav' + s, 'chest', [k * 0.04, 1.42, 0]],
    ['arm' + s, 'clav' + s, [k * DIM.shW, DIM.shY, 0.01]],
    ['fore' + s, 'arm' + s, [k * DIM.shW, DIM.shY - DIM.upper, 0.01]],
    ['hand' + s, 'fore' + s, [k * DIM.shW, DIM.shY - DIM.upper - DIM.fore, 0.01]],
    ['fing' + s, 'hand' + s, [k * DIM.shW, DIM.shY - DIM.upper - DIM.fore - 0.085, 0.01]],
    ['thigh' + s, 'hips', [k * DIM.hipW, DIM.hip - 0.02, 0]],
    ['shin' + s, 'thigh' + s, [k * DIM.hipW, DIM.hip - 0.02 - DIM.thigh, 0]],
    ['foot' + s, 'shin' + s, [k * DIM.hipW, DIM.hip - 0.02 - DIM.thigh - DIM.shin, 0]],
  );
}
export const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
export const BPOS = Object.fromEntries(BONES.map((b) => [b[0], b[2]]));

export function skeleton() {
  const bones = {}, list = [];
  for (const [n, p, w] of BONES) {
    const b = new THREE.Bone(); b.name = n;
    const pw = p ? BPOS[p] : [0, 0, 0];
    b.position.set(w[0] - pw[0], w[1] - pw[1], w[2] - pw[2]);
    b.userData.rest = b.position.clone();
    if (p) bones[p].add(b);
    bones[n] = b; list.push(b);
  }
  return { bones, list };
}

const sst = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const gauss = (x, c, w) => Math.exp(-((x - c) * (x - c)) / (w * w));

// Catmull-rom through a column of key rings.
function sampleKeys(keys, n) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const f = (i / n) * (keys.length - 1), k = Math.min(keys.length - 2, Math.floor(f)), t = f - k;
    const p0 = keys[Math.max(0, k - 1)], p1 = keys[k], p2 = keys[k + 1], p3 = keys[Math.min(keys.length - 1, k + 2)];
    out.push(p1.map((_, c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t * t * t)));
  }
  return out;
}

// Vertical loft. keys: [y, rx, rzFront, rzBack, cx, cz] ordered by increasing y.
function loft(b, keys, o = {}) {
  const rings = sampleKeys(keys, o.n || keys.length * 3), seg = o.seg || 16, sq = o.sq || 2;
  const ex = (v) => Math.sign(v) * Math.abs(v) ** (2 / sq);
  let len = 0; const acc = rings.map((r, i) => (len += i ? Math.abs(r[0] - rings[i - 1][0]) : 0));
  const fn = (u, v) => {
    const r = rings[Math.round(v * (rings.length - 1))], a = u * Math.PI * 2 + (o.a0 ?? Math.PI / 2);
    const c = Math.cos(a), s = Math.sin(a);
    let rx = Math.max(0, r[1]), rz = Math.max(0, s < 0 ? r[2] : r[3]);
    let k = 1 + (o.bump ? o.bump(a, r[0], v) : 0);
    let x = ex(c) * rx * k, z = ex(s) * rz * k;
    return [r[4] + x, r[0], r[5] + z];
  };
  const circ = (o.uvs || 2);
  b.grid(seg, rings.length - 1, fn, { wrap: true, flip: true, uvFn: (u, v) => [u * circ * 0.35 + (o.uo || 0), acc[Math.round(v * (rings.length - 1))] * circ * 0.5], shade: o.shade });
}

export const COATS = [
  { shirt: [0.50, 0.44, 0.36], vest: [0.20, 0.17, 0.14], legs: [0.20, 0.19, 0.18], scarf: [0.55, 0.10, 0.07], hat: [0.62, 0.48, 0.16], skin: [0.62, 0.43, 0.33] },
  { shirt: [0.36, 0.42, 0.50], vest: [0.24, 0.20, 0.15], legs: [0.24, 0.21, 0.17], scarf: [0.75, 0.6, 0.2], hat: [0.70, 0.68, 0.62], skin: [0.50, 0.34, 0.25] },
  { shirt: [0.46, 0.30, 0.24], vest: [0.16, 0.18, 0.20], legs: [0.17, 0.18, 0.22], scarf: [0.2, 0.4, 0.55], hat: [0.55, 0.16, 0.10], skin: [0.68, 0.48, 0.38] },
  { shirt: [0.40, 0.44, 0.34], vest: [0.26, 0.22, 0.16], legs: [0.22, 0.20, 0.18], scarf: [0.8, 0.78, 0.7], hat: [0.20, 0.32, 0.45], skin: [0.36, 0.24, 0.17] },
  { shirt: [0.55, 0.52, 0.48], vest: [0.30, 0.14, 0.10], legs: [0.26, 0.24, 0.20], scarf: [0.25, 0.45, 0.25], hat: [0.75, 0.72, 0.66], skin: [0.60, 0.42, 0.32] },
  { shirt: [0.42, 0.40, 0.40], vest: [0.22, 0.20, 0.18], legs: [0.25, 0.22, 0.18], scarf: [0.5, 0.5, 0.55], hat: [0.30, 0.24, 0.18], skin: [0.64, 0.45, 0.36] },
  { shirt: [0.48, 0.40, 0.30], vest: [0.18, 0.22, 0.18], legs: [0.20, 0.20, 0.22], scarf: [0.6, 0.35, 0.15], hat: [0.36, 0.30, 0.22], skin: [0.55, 0.38, 0.29] },
  { shirt: [0.34, 0.36, 0.40], vest: [0.28, 0.24, 0.20], legs: [0.18, 0.17, 0.16], scarf: [0.55, 0.2, 0.3], hat: [0.25, 0.36, 0.26], skin: [0.66, 0.47, 0.37] },
];

const torsoW = (x, y) => {
  if (y < 1.08) return [BI.hips, BI.spine, sst(0.98, 1.12, y)];
  if (y < 1.47) return [BI.spine, BI.chest, sst(1.12, 1.3, y)];
  return [BI.chest, BI.neck, sst(1.47, 1.53, y)];
};

const geoCache = new Map();
export function bodyGeometry(coat = 0, lod = 1) {
  const key = coat + ':' + lod;
  if (geoCache.has(key)) return geoCache.get(key);
  const C = COATS[coat % COATS.length];
  const b = new Builder();
  const S = (n) => Math.max(6, Math.round(n * lod));
  const grime = (x, y, z) => 0.8 + 0.22 * noise3(x * 7 + coat, y * 7, z * 7) - 0.25 * sst(1.25, 0.95, y) * 0.6;
  const folds = (amt, f = 30) => (a, y) => amt * (Math.sin(y * f + Math.sin(a * 2 + y * 9) * 2.0) * 0.6 + noise3(Math.cos(a) * 2, y * 14, Math.sin(a) * 2) * 0.8);

  // ---- trousers: pelvis
  b.mat(L.cloth, C.legs, 1).bind(torsoW);
  const tShade = (u, v, p) => grime(p[0], p[1], p[2]);
  loft(b, [[0.84, 0.05, 0.05, 0.05, 0, 0.01], [0.87, 0.13, 0.085, 0.10, 0, 0.01], [0.93, 0.165, 0.10, 0.12, 0, 0.01], [1.0, 0.16, 0.105, 0.11, 0, 0.005], [1.05, 0.15, 0.10, 0.10, 0, 0]], { seg: S(18), n: 8, shade: tShade, sq: 2.3 });

  // ---- shirt torso
  b.mat(L.cloth, C.shirt, 1);
  const torso = [[1.0, 0.152, 0.104, 0.104, 0, 0], [1.08, 0.150, 0.108, 0.098, 0, 0], [1.18, 0.152, 0.112, 0.10, 0, 0], [1.28, 0.168, 0.122, 0.108, 0, 0], [1.36, 0.176, 0.118, 0.112, 0, 0.005], [1.415, 0.182, 0.098, 0.104, 0, 0.01], [1.455, 0.15, 0.078, 0.088, 0, 0.012], [1.485, 0.095, 0.064, 0.07, 0, 0.012], [1.505, 0.066, 0.058, 0.062, 0, 0.012]];
  loft(b, torso, { seg: S(20), n: S(18), sq: 2.5, bump: folds(0.022, 55), shade: tShade });
  // waistcoat, open at the front
  b.mat(L.cloth, C.vest, 1);
  {
    const vk = torso.slice(0, 7).map((k, i) => [k[0] - (i === 0 ? 0.07 : 0), k[1] + 0.012 - (i >= 5 ? 0.03 : 0) - (i === 4 ? 0.012 : 0), k[2] + 0.012, k[3] + 0.012, 0, k[5]]);
    vk[6] = [1.455, 0.10, 0.07, 0.092, 0, 0.012];
    const rings = sampleKeys(vk, S(14));
    const gap = (y) => 0.03 + sst(1.15, 1.45, y) * 0.55;
    b.grid(S(20), rings.length - 1, (u, v) => {
      const r = rings[Math.round(v * (rings.length - 1))], g = gap(r[0]);
      const a = -Math.PI / 2 + g + u * (Math.PI * 2 - 2 * g), c = Math.cos(a), s = Math.sin(a);
      const ex = (q) => Math.sign(q) * Math.abs(q) ** 0.8;
      const hem = v < 0.01 ? -0.03 * Math.max(0, -s) * (1 - Math.abs(c)) : 0;
      return [ex(c) * r[1], r[0] + hem, r[5] + ex(s) * (s < 0 ? r[2] : r[3])];
    }, { flip: true, uv: [1.2, 0.8], shade: tShade });
    // buttons
    b.mat(L.flat, [0.3, 0.25, 0.18], 0.4, 0.6);
    for (let i = 0; i < 4; i++) b.ball(0.008, 0.012, 1.0 + i * 0.055, -0.121 - i * 0.002, { n: 5 });
  }
  // belt and battery
  b.mat(L.flat, [0.07, 0.045, 0.03], 0.55).bind([BI.hips]);
  loft(b, [[0.985, 0.166, 0.118, 0.118, 0, 0.003], [0.99, 0.171, 0.123, 0.123, 0, 0.003], [1.035, 0.168, 0.121, 0.12, 0, 0.003], [1.04, 0.162, 0.115, 0.114, 0, 0.003]], { seg: S(20), n: 3, sq: 2.5 });
  b.mat(L.iron, [1.2, 0.95, 0.5], 0.4, 0.9); b.box(0.05, 0.045, 0.012, 0, 1.012, -0.124);
  b.mat(L.iron, [0.5, 0.2, 0.15], 0.5, 0.3); b.box(0.05, 0.13, 0.11, -0.185, 0.95, 0.03, 0.2);
  // neckerchief
  b.mat(L.cloth, C.scarf, 1).bind((x, y) => [BI.chest, BI.neck, sst(1.46, 1.54, y) * 0.7]);
  loft(b, [[1.455, 0.09, 0.088, 0.085, 0, 0.008], [1.485, 0.086, 0.082, 0.082, 0, 0.008], [1.525, 0.07, 0.068, 0.07, 0, 0.01], [1.545, 0.06, 0.058, 0.062, 0, 0.01]], { seg: S(14), n: 6, bump: (a, y) => 0.07 * Math.sin(a * 5 + y * 80) });
  b.bind([BI.chest]);
  b.grid(4, 4, (u, v) => { const w = 0.06 * (1 - v); return [(u - 0.5) * 2 * w + 0.01, 1.475 - v * 0.13, -0.085 - v * 0.05 - 0.012 * Math.sin(v * 3) - 0.01 * (1 - Math.abs(u - 0.5) * 2)]; }, { flip: true, uv: [0.3, 0.3] });
  b.ball(0.022, 0.008, 1.468, -0.083, { n: 6 });

  // ---- neck & head
  const skin = C.skin, soot = (k) => [skin[0] * k, skin[1] * k, skin[2] * k];
  b.mat(L.flat, soot(0.5), 0.6).bind((x, y) => (y < 1.56 ? [BI.neck, BI.head, sst(1.52, 1.58, y)] : [BI.head]));
  loft(b, [[1.46, 0.066, 0.058, 0.066, 0, 0.012], [1.52, 0.058, 0.052, 0.06, 0, 0.01], [1.57, 0.056, 0.054, 0.06, 0, 0.008], [1.62, 0.058, 0.05, 0.07, 0, 0.01]], { seg: S(14), n: 6, shade: (u, v, p) => (0.5 + 0.5 * sst(1.57, 1.5, p[1])) * (0.85 + 0.3 * noise3(p[0] * 40, p[1] * 40, p[2] * 40)) });
  head(b, C, coat, S, lod);

  // ---- limbs
  for (const [s, k] of [['L', -1], ['R', 1]]) {
    const ax = k * DIM.shW, az = 0.01, y0 = DIM.shY, ye = y0 - DIM.upper, yw = ye - DIM.fore;
    const armW = (x, y) => {
      if (y > y0 - 0.09) return [BI['arm' + s], BI.chest, sst(y0 - 0.09, y0 + 0.04, y) * (Math.abs(x) < DIM.shW ? 0.75 : 0.4)];
      if (y > ye - 0.06) return [BI['arm' + s], BI['fore' + s], sst(ye + 0.05, ye - 0.05, y)];
      return [BI['fore' + s], BI['hand' + s], sst(yw + 0.03, yw - 0.01, y)];
    };
    // sleeve to mid forearm, rolled
    b.mat(L.cloth, C.shirt, 1).bind(armW);
    const sl = [[ye - 0.07, 0.047, 0.049, 0.049, ax, az], [ye - 0.06, 0.054, 0.056, 0.056, ax, az], [ye - 0.035, 0.055, 0.057, 0.057, ax, az], [ye - 0.02, 0.049, 0.051, 0.051, ax, az],
      [ye + 0.03, 0.05, 0.052, 0.054, ax, az], [ye + 0.14, 0.055, 0.059, 0.058, ax, az], [y0 - 0.07, 0.058, 0.063, 0.063, ax - k * 0.006, az], [y0 - 0.02, 0.056, 0.064, 0.064, ax - k * 0.016, az], [y0 + 0.015, 0.046, 0.056, 0.056, ax - k * 0.034, az], [y0 + 0.035, 0.03, 0.04, 0.04, ax - k * 0.06, az], [y0 + 0.04, 0.005, 0.01, 0.01, ax - k * 0.08, az]];
    loft(b, sl, { seg: S(12), n: S(20), bump: folds(0.035, 60), shade: tShade, uo: k });
    // forearm
    b.mat(L.flat, soot(0.6), 0.6);
    loft(b, [[yw - 0.01, 0.022, 0.03, 0.03, ax, az], [yw + 0.04, 0.026, 0.033, 0.033, ax, az], [ye - 0.12, 0.038, 0.043, 0.043, ax, az], [ye - 0.05, 0.043, 0.046, 0.046, ax, az]], { seg: S(10), n: 8, shade: (u, v, p) => 0.7 + 0.4 * noise3(p[0] * 30, p[1] * 20, p[2] * 30) });
    // gloved hand: palm faces inward (-k)
    b.mat(L.cloth, [0.30, 0.22, 0.15], 0.8).bind([BI['hand' + s]]);
    loft(b, [[yw - 0.095, 0.014, 0.036, 0.036, ax, az], [yw - 0.08, 0.019, 0.043, 0.043, ax, az], [yw - 0.04, 0.02, 0.042, 0.04, ax, az], [yw, 0.022, 0.032, 0.032, ax, az], [yw + 0.035, 0.03, 0.038, 0.038, ax, az], [yw + 0.04, 0.026, 0.034, 0.034, ax, az]], { seg: S(10), n: 8, sq: 2.6 });
    b.bind((x, y) => [BI['hand' + s], BI['fing' + s], sst(yw - 0.075, yw - 0.095, y)]);
    for (let i = 0; i < 4; i++) {
      const fz = az - 0.031 + i * 0.0205, len = [0.07, 0.08, 0.076, 0.062][i];
      loft(b, [[yw - 0.085 - len, 0.004, 0.004, 0.004, ax - k * 0.012, fz], [yw - 0.08 - len, 0.009, 0.0095, 0.0095, ax - k * 0.011, fz], [yw - 0.085 - len * 0.5, 0.0105, 0.0105, 0.0105, ax - k * 0.006, fz], [yw - 0.08, 0.012, 0.011, 0.011, ax, fz]], { seg: 6, n: 5 });
    }
    b.bind([BI['hand' + s]]);
    b.tube([[ax - k * 0.005, yw - 0.025, az - 0.03], [ax - k * 0.018, yw - 0.055, az - 0.055], [ax - k * 0.026, yw - 0.09, az - 0.058], [ax - k * 0.028, yw - 0.1, az - 0.056]], (v) => 0.015 * (1 - v * v * 0.6), { n: 6, segs: 6 });

    // leg
    const lx = k * DIM.hipW, yh = DIM.hip - 0.02, yk = yh - DIM.thigh, ya = yk - DIM.shin;
    const legW = (x, y) => {
      if (y > yh - 0.1) return [BI['thigh' + s], BI.hips, sst(yh - 0.1, yh + 0.04, y) * 0.6];
      if (y > ya + 0.1) return [BI['thigh' + s], BI['shin' + s], sst(yk + 0.07, yk - 0.07, y)];
      return [BI['shin' + s], BI['foot' + s], sst(ya + 0.06, ya, y)];
    };
    b.mat(L.cloth, C.legs, 1).bind(legW);
    loft(b, [[0.17, 0.058, 0.062, 0.062, lx, 0], [0.2, 0.064, 0.068, 0.068, lx, 0], [0.26, 0.06, 0.062, 0.066, lx, 0.005], [0.36, 0.064, 0.064, 0.074, lx, 0.008], [yk, 0.066, 0.072, 0.068, lx, 0], [yk + 0.1, 0.072, 0.078, 0.076, lx, 0],
      [yh - 0.18, 0.086, 0.092, 0.094, lx, 0.005], [yh - 0.06, 0.088, 0.096, 0.108, lx * 0.93, 0.008], [yh + 0.03, 0.07, 0.09, 0.1, lx * 0.85, 0.008]], { seg: S(14), n: S(22), bump: (a, y) => folds(0.035, 45)(a, y) + 0.05 * gauss(y, yk, 0.06) * Math.sin(y * 90 + a), shade: (u, v, p) => grime(p[0], p[1], p[2]) * (0.65 + 0.35 * sst(0.15, 0.6, p[1])), uo: k * 2 });
    // knee pad
    b.mat(L.flat, [0.09, 0.065, 0.045], 0.6);
    b.ball(0.06, lx, yk, -0.058, { sy: 1.3, sz: 0.45, n: S(10) });
    // boot
    b.mat(L.flat, [0.045, 0.035, 0.03], 0.5).bind((x, y) => [BI['shin' + s], BI['foot' + s], sst(ya + 0.07, ya + 0.01, y)]);
    loft(b, [[0.06, 0.05, 0.07, 0.06, lx, 0], [0.11, 0.048, 0.055, 0.055, lx, 0.005], [0.19, 0.054, 0.058, 0.058, lx, 0.005], [0.2, 0.05, 0.054, 0.054, lx, 0.005]], { seg: S(12), n: 5 });
    b.bind([BI['foot' + s]]);
    // foot last: loft along z by building along y then rotating
    b.push(lx, 0, 0, 0, -Math.PI / 2, 0); // local +y -> -z (toe), local +z -> +y (up)
    const last = (sc, lift) => [[-0.085, 0.01, 0.01, 0.01, 0, 0.04], [-0.075, 0.036, 0.035, 0.04, 0, 0.045], [-0.03, 0.046, 0.04, 0.06, 0, 0.048], [0.04, 0.05, 0.04, 0.055, 0, 0.045], [0.11, 0.054, 0.036, 0.036, 0, 0.04], [0.17, 0.046, 0.03, 0.026, 0, 0.036], [0.2, 0.02, 0.015, 0.012, 0, 0.032], [0.205, 0.002, 0.002, 0.002, 0, 0.03]].map((r) => [r[0], r[1] * sc, r[2], r[3] * (lift ? 0.3 : 1), 0, lift ? 0.03 : r[5]]);
    loft(b, last(1, 0), { seg: S(12), n: 12, sq: 2.6 });
    b.mat(L.flat, [0.02, 0.018, 0.016], 0.8);
    loft(b, last(1.08, 1).map((r) => [r[0] * 1.02, r[1], r[1] > 0.015 ? 0.03 : r[2], r[1] > 0.015 ? 0.004 : 0.002, 0, 0.03 - 0.0]), { seg: S(12), n: 10, sq: 4 });
    b.pop();
  }
  const g = b.geometry();
  geoCache.set(key, g);
  return g;
}

const HEAD_Y = 1.648;
function head(b, C, coat, S, lod) {
  const cy = HEAD_Y, skin = C.skin;
  // Head shape. Units: metres from the head centre; -z is the face.
  const shape = (dx, dy, dz) => {
    const f = Math.max(0, -dz);
    const w = 0.073, h = 0.118, d = 0.102;
    const sq = (v, e) => Math.sign(v) * Math.abs(v) ** e;
    let x = sq(dx, 0.92) * w, y = dy * h, z = dz * d;
    // jaw narrows steadily toward the chin; the face is narrower than the skull
    x *= 1 - 0.13 * sst(0.0, -0.55, dy) - 0.34 * sst(-0.5, -1.0, dy);
    x *= 1 - 0.10 * sst(0.3, 0.9, f) * sst(0.2, -0.4, dy);
    if (dz > 0) z *= 1 - 0.5 * sst(0.0, -0.8, dy);
    else {
      z = -d * (Math.abs(dz) ** 0.72);
      // carry the lower face forward so the profile stays upright
      z -= 0.016 * sst(-0.3, -0.85, dy) * sst(0.0, 0.5, f) * (Math.abs(dz) + 0.3);
      z *= 1 - sst(-0.9, -1, dy) * 0.6;
    }
    if (dy < 0) y = -h * (Math.abs(dy) ** 0.85) * (1 - 0.3 * sst(0.1, 0.8, dz));
    // features in face coordinates (metres)
    let p = 0;
    if (f > 0) {
      const X = Math.abs(x), Y = y;
      const g = (cx, cyy, rx, ry) => Math.exp(-(((X - cx) / rx) ** 2) - (((Y - cyy) / ry) ** 2));
      // nose ridge and tip
      const nt = sst(0.022, -0.03, Y);
      const nw = 0.007 + 0.008 * nt;
      p += (0.004 + 0.016 * nt) * Math.exp(-((X / nw) ** 2)) * sst(0.03, 0.012, Y) * sst(-0.042, -0.03, Y);
      p += 0.006 * g(0, -0.026, 0.011, 0.009);
      p += 0.009 * g(0.014, -0.031, 0.007, 0.007); // alae
      p -= 0.013 * g(0.031, 0.008, 0.016, 0.011); // sockets
      p += 0.008 * g(0.028, 0.027, 0.026, 0.008); // brow ridge
      p += 0.004 * g(0, 0.026, 0.012, 0.01);
      p += 0.008 * g(0.047, -0.018, 0.016, 0.013); // cheekbones
      p -= 0.006 * g(0.045, -0.055, 0.014, 0.018); // hollow cheeks
      p += 0.006 * g(0, -0.058, 0.026, 0.016); // muzzle
      p += 0.004 * g(0, -0.054, 0.02, 0.004) + 0.004 * g(0, -0.066, 0.018, 0.005);
      p -= 0.004 * g(0, -0.06, 0.022, 0.0025);
      p -= 0.004 * g(0, -0.078, 0.02, 0.006);
      p += 0.009 * g(0, -0.095, 0.02, 0.013); // chin
      p *= sst(0.15, 0.6, f);
    }
    return [x, cy + y, z - p - 0.012];
  };
  const nu = lod < 1 ? 28 : 64, nv = lod < 1 ? 20 : 52;
  const dir = (u, v) => {
    let a = (u - 0.5) * 2; a = Math.sign(a) * (Math.abs(a) ** 1.7) * Math.PI;
    let t = (v - 0.5) * 2; t = Math.sign(t) * Math.abs(t) ** 1.15;
    const ph = t * Math.PI * 0.4995;
    return [Math.sin(a) * Math.cos(ph), Math.sin(ph), -Math.cos(a) * Math.cos(ph)];
  };
  const base = b.count;
  b.mat(L.flat, [1, 1, 1], 0.5).bind([BI.head]);
  b.grid(nu, nv, (u, v) => shape(...dir(u, v)), { wrap: true, flip: true });
  const hair = [[0.05, 0.035, 0.025], [0.03, 0.025, 0.02], [0.16, 0.08, 0.04], [0.02, 0.02, 0.02], [0.2, 0.17, 0.14], [0.32, 0.31, 0.29], [0.12, 0.06, 0.03], [0.05, 0.04, 0.03]][coat % 8];
  const beard = [0.55, 0.25, 0.9, 0.35, 0.0, 1, 0.7, 0.0][coat % 8];
  const tash = [1, 0, 1, 1, 0, 1, 1, 0][coat % 8];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const o = (base + j * (nu + 1) + i) * 3, [dx, dy, dz] = dir(i / nu, j / nv);
    const X = Math.abs(b.pos[o]), Y = b.pos[o + 1] - cy, Z = b.pos[o + 2] + 0.012, f = sst(0.0, 0.05, -Z);
    const g = (cx, cyy, rx, ry) => f * Math.exp(-(((X - cx) / rx) ** 2) - (((Y - cyy) / ry) ** 2));
    const c = [skin[0], skin[1], skin[2]];
    const mixc = (t, k) => { k = Math.min(1, Math.max(0, k)); for (let e = 0; e < 3; e++) c[e] += (t[e] - c[e]) * k; };
    mixc([skin[0], skin[1] * 0.72, skin[2] * 0.68], 0.5 * g(0.04, -0.03, 0.02, 0.018) + 0.5 * g(0, -0.028, 0.012, 0.01));
    const nz = noise3(dx * 6 + coat * 3, dy * 6, dz * 6) * 0.5 + noise3(dx * 17, dy * 17 + coat, dz * 17) * 0.25;
    // dust lies heaviest on brow, cheeks and jaw; sweat clears tracks
    const clean = g(0.031, 0.006, 0.02, 0.012) * 0.5 + g(0.012, -0.045, 0.02, 0.012) * 0.2;
    mixc([0.03, 0.028, 0.027], 0.5 + nz * 0.3 - clean + 0.15 * sst(0.02, 0.06, Y));
    mixc([0.05, 0.035, 0.03], 0.55 * g(0.031, 0.01, 0.02, 0.012));
    mixc([skin[0] * 0.55, skin[1] * 0.3, skin[2] * 0.28], 0.8 * g(0, -0.06, 0.021, 0.008));
    mixc([0.02, 0.012, 0.01], g(0, -0.0605, 0.022, 0.0028) + 0.8 * g(0.008, -0.038, 0.005, 0.003));
    const bl = sst(-0.022, -0.05, Y + (X > 0.05 ? 0.03 : 0) - (Z > 0 ? 0.2 : 0) ) * (1 - g(0, -0.06, 0.024, 0.009)) * sst(0.03, -0.01, Z);
    mixc(hair, beard * Math.max(bl, sst(0.058, 0.066, X) * sst(0.03, 0.0, Y) * sst(0.02, -0.01, Z) * 0.9) * (0.75 + nz));
    if (tash) mixc(hair, 1.3 * g(0.012, -0.048, 0.02, 0.0065));
    mixc(hair, 1.4 * g(0.031, 0.027 + (X - 0.03) * -0.15, 0.02, 0.0055));
    // scalp hair below the helmet rim
    const line = Z < -0.03 ? 0.062 - sst(0.03, 0.07, X) * 0.05 : Z < 0.02 ? 0.03 - sst(-0.03, 0.0, Z) * 0.0 : -0.05 + 0.0;
    const side = Z >= -0.045 && Z < -0.02 ? 0.0 : line;
    mixc(hair, 0.9 * sst(side, side + 0.02, Y) * (Math.abs(Z) < 0.02 && Y < 0.02 && Y > -0.03 ? 0 : 1));
    b.col[o] = c[0]; b.col[o + 1] = c[1]; b.col[o + 2] = c[2];
  }
  const surf = (x, y) => { // find the surface point over face coords
    let lo = null, best = 1e9;
    for (let q = base; q < base + (nu + 1) * (nv + 1); q++) { const o = q * 3; if (b.pos[o + 2] > -0.03) continue; const d = (b.pos[o] - x) ** 2 + (b.pos[o + 1] - cy - y) ** 2; if (d < best) { best = d; lo = b.pos[o + 2]; } }
    return lo;
  };
  const lid = [skin[0] * 0.42, skin[1] * 0.36, skin[2] * 0.33];
  for (const k of [-1, 1]) {
    const ex = k * 0.031, ey = cy + 0.008, ez = surf(ex, 0.008);
    b.mat(L.flat, [0.5, 0.46, 0.42], 0.15); b.ball(0.0125, ex, ey, ez + 0.0075, { n: 10, sz: 0.8 });
    b.mat(L.flat, [0.03, 0.02, 0.012], 0.1); b.ball(0.0062, ex, ey, ez - 0.0012, { n: 8, sz: 0.5 });
    b.mat(L.flat, lid, 0.6);
    b.ball(0.0145, ex, ey + 0.0075, ez + 0.0065, { n: 10, sz: 0.85, sy: 0.62, sx: 1.1 });
    b.ball(0.013, ex, ey - 0.0095, ez + 0.0075, { n: 8, sz: 0.8, sy: 0.5, sx: 1.1 });
    b.mat(L.flat, [skin[0] * 0.55, skin[1] * 0.45, skin[2] * 0.42], 0.6); b.ball(0.02, k * 0.073, cy - 0.008, 0.004, { n: 8, sx: 0.4, sy: 1.5, sz: 0.95, ry: k * 0.3 });
  }
  if (tash && lod >= 1) {
    b.mat(L.cloth, hair.map((v) => v * 1.6 + 0.02), 1);
    const z = surf(0, -0.047);
    for (const k of [-1, 1]) b.ball(0.016, k * 0.014, cy - 0.048, z + 0.006, { n: 8, sx: 1.25, sy: 0.5, sz: 0.6, rz: -k * 0.25, ry: -k * 0.35 });
  }
  // helmet: a snug fibre cap
  const hatC = C.hat.map((v) => v * 0.62);
  b.mat(L.flat, hatC, 0.38);
  const hy = cy + 0.04;
  b.push(0, hy, -0.006, 0, 0.1, 0);
  const hs = (u, v, p) => 0.55 + 0.6 * (noise3(p[0] * 30 + u, p[1] * 30 + coat, p[2] * 30) * 0.5 + 0.5);
  b.lathe([[0.088, -0.012], [0.092, 0.0], [0.091, 0.025], [0.083, 0.055], [0.064, 0.08], [0.036, 0.095], [0, 0.099]], 0, 0, 0, { n: S(24), sx: 0.94, sz: 1.2, shade: hs });
  const brim = (u, v, dy) => { const a = u * Math.PI * 2, f = Math.max(0, -Math.sin(a)); const r = 0.088 + v * (0.012 + 0.048 * f ** 3); return [Math.cos(a) * r * 0.94, -0.008 - v * (0.006 + 0.012 * f) + dy, Math.sin(a) * r * 1.2]; };
  b.grid(S(24), 2, (u, v) => brim(u, v, 0), { wrap: true });
  b.grid(S(24), 1, (u, v) => brim(u, v, -0.005), { wrap: true, flip: true });
  b.tube([[0, 0.03, -0.108], [0, 0.075, -0.075], [0, 0.1, 0], [0, 0.075, 0.075], [0, 0.03, 0.108]], 0.008, { n: 5, segs: 12 });
  b.mat(L.iron, [0.4, 0.4, 0.4], 0.4, 0.7); b.box(0.03, 0.04, 0.03, 0, 0.035, -0.104, 0, 0.25);
  b.mat(L.iron, [1.1, 0.9, 0.6], 0.35, 0.8); b.cyl(0.026, 0.036, 0, 0.04, -0.126, { rx: Math.PI / 2, n: 12 });
  b.mat(L.flat, [1, 0.85, 0.6], 0.2, 0, 2.5); b.cyl(0.02, 0.006, 0, 0.04, -0.145, { rx: Math.PI / 2, n: 12 });
  b.pop();
}
export const LAMP_LOCAL = [0, HEAD_Y + 0.08 - BPOS.head[1], -0.18];
