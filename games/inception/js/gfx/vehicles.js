// Lofted car bodies. +x forward, wheels on y=0.
import { Mesh, MAT, scalec } from './mesh.js';

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// piecewise smooth profile through [x, y] keys
const prof = K => x => {
  if (x <= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++) if (x <= K[i][0]) {
    const p0 = K[Math.max(0, i - 2)], p1 = K[i - 1], p2 = K[i], p3 = K[Math.min(K.length - 1, i + 1)], t = (x - p1[0]) / (p2[0] - p1[0]);
    const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * (p2[0] - p1[0]), m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * (p2[0] - p1[0]);
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
  }
  return K[K.length - 1][1];
};

// skin a grid of rings; pick(i,j) chooses the material of each cell
function loft(m, rings, pick, closed = false) {
  const R = rings.length, C = rings[0].length;
  const nrm = rings.map((ring, i) => ring.map((p, j) => {
    const a = rings[Math.max(0, i - 1)][j], b = rings[Math.min(R - 1, i + 1)][j], c = ring[Math.max(0, j - 1)], d = ring[Math.min(C - 1, j + 1)];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    return n.map(q => q / l);
  }));
  const cache = new Map();
  const vert = (i, j, key) => { const k = key + ':' + (i * C + j); let v = cache.get(k); if (v === undefined) { const p = rings[i][j], n = nrm[i][j]; v = m.v(p[0], p[1], p[2], n[0], n[1], n[2]); cache.set(k, v); } return v; };
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < C - 1; j++) {
    const key = pick(i, j); if (key === null) continue;
    const a = vert(i, j, key), b = vert(i + 1, j, key), c = vert(i + 1, j + 1, key), d = vert(i, j + 1, key);
    m.idx.push(a, b, c, a, c, d);
  }
}

const KINDS = {
  sedan: { L: 4.6, W: 0.9, wb: 1.4, wr: 0.33, belt: [[-2.3, 0.86], [-2.1, 0.98], [-1.2, 1.0], [0.8, 0.96], [1.8, 0.86], [2.3, 0.7]], roof: [[-1.75, 0.98], [-1.0, 1.4], [-0.3, 1.46], [0.25, 1.42], [1.0, 0.95]], cab: [-1.75, 1.0], top: [-1.0, 0.25], sill: 0.3 },
  hatch: { L: 4.0, W: 0.86, wb: 1.25, wr: 0.31, belt: [[-2.0, 0.95], [-1.8, 1.0], [0.7, 0.96], [1.6, 0.86], [2.0, 0.72]], roof: [[-1.95, 1.0], [-1.6, 1.45], [-0.6, 1.52], [0.15, 1.47], [0.95, 0.95]], cab: [-1.95, 0.95], top: [-1.6, 0.15], sill: 0.3 },
  suv: { L: 4.7, W: 0.96, wb: 1.45, wr: 0.38, belt: [[-2.35, 1.1], [-2.2, 1.16], [0.9, 1.14], [2.0, 1.08], [2.35, 0.95]], roof: [[-2.3, 1.14], [-2.05, 1.72], [-0.5, 1.78], [0.35, 1.74], [1.1, 1.13]], cab: [-2.3, 1.1], top: [-2.05, 0.35], sill: 0.4 },
  van: { L: 5.4, W: 1.02, wb: 1.75, wr: 0.38, belt: [[-2.7, 1.25], [-2.6, 1.3], [1.9, 1.3], [2.5, 1.18], [2.7, 1.0]], roof: [[-2.7, 1.28], [-2.62, 2.3], [-2.3, 2.42], [1.2, 2.42], [1.5, 2.3], [2.15, 1.29]], cab: [-2.7, 2.15], top: [-2.5, 1.3], sill: 0.42, van: true },
};

function wheel(m, x, y, z, r, side, seg) {
  m.at(x, y, z, 0, 1, 0, side * Math.PI / 2);
  m.set('#161616', MAT.rubber); m.lathe(0, 0, 0, [[r * 0.62, -0.11], [r * 0.93, -0.12], [r, -0.07], [r, 0.07], [r * 0.93, 0.12], [r * 0.64, 0.11]], seg);
  m.set('#8d9096', MAT.chrome); m.lathe(0, 0, 0, [[r * 0.64, 0.11], [r * 0.6, 0.08], [r * 0.2, 0.1], [0, 0.11]], seg);
  m.set('#1c1d20', MAT.rubber);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; m.at(Math.cos(a) * r * 0.4, 0.1, Math.sin(a) * r * 0.4, -a); m.top(-r * 0.1, -r * 0.07, r * 0.1, r * 0.07, 0.005); m.pop(); }
  m.pop();
}

export function vehicle(m, kind, col, o = {}) {
  const K = KINDS[kind] || KINDS.sedan, h = K.L / 2, det = o.det ?? 2, N = det > 1 ? 34 : 16;
  const belt = prof(K.belt), roof = prof(K.roof);
  const width = x => K.W * (1 - 0.16 * sm(h - 0.7, h, Math.abs(x)) ** 1.5) * (K.van ? 1 + 0.1 * sm(h - 0.7, h, Math.abs(x)) : 1);
  const xs = []; for (let i = 0; i <= N; i++) { const t = i / N; xs.push(-h + K.L * (0.5 - 0.5 * Math.cos(t * Math.PI)) * 0.35 + (-h + K.L * t + h) * 0.65); }
  // lower body: half section from the sill up over the shoulder to the centre line
  const sec = K.van ? [[0.94, 0], [1, 0.12], [1, 0.5], [0.995, 0.9], [0.97, 1], [0.6, 1.02], [0, 1.03]] : [[0.9, 0], [0.98, 0.1], [1.0, 0.4], [0.995, 0.72], [0.96, 0.93], [0.86, 1.0], [0.5, 1.04], [0, 1.05]];
  const body = xs.map(x => {
    const end = sm(h - 0.25, h, Math.abs(x));
    let y0 = K.sill + end * 0.12; const y1 = belt(x) - end * 0.08, w = width(x) * (1 - end * 0.12);
    for (const wx of [-K.wb, K.wb]) { const d = Math.abs(x - wx), ar = K.wr + 0.07; if (d < ar) y0 = Math.max(y0, K.wr + Math.sqrt(ar * ar - d * d) * 0.95); }
    const half = sec.map(([a, b]) => [x, y0 + (y1 - y0) * Math.min(b, 1) + Math.max(0, b - 1), a * w]);
    return [...half, ...half.slice(0, -1).reverse().map(p => [p[0], p[1], -p[2]])];
  });
  const C = body[0].length;
  loft(m, body, (i, j) => {
    const jj = j < C / 2 ? j : C - 2 - j;
    if (jj === 0) { m.set('#1a1a1c', MAT.rubber); return 'k'; }
    m.set(col, MAT.paint); return 'p';
  });
  // end caps
  for (const [i, s] of [[0, -1], [N, 1]]) {
    const r = body[i], cy = (r[0][1] + r[sec.length - 1][1]) / 2; m.set(col, MAT.paint);
    const c = m.v(r[0][0] + s * 0.04, cy, 0, s, 0, 0), b = m.n; for (const p of r) m.v(p[0], p[1], p[2], s, 0, 0);
    for (let j = 0; j < C; j++) { const a = b + j, d = b + (j + 1) % C; if (s > 0) m.idx.push(c, d, a); else m.idx.push(c, a, d); }
  }
  // cabin
  const [c0, c1] = K.cab, M = det > 1 ? 22 : 10, cx = [];
  for (let i = 0; i <= M; i++) cx.push(c0 + (c1 - c0) * i / M);
  const csec = K.van ? [[0.97, 0], [0.96, 0.15], [0.93, 0.75], [0.9, 0.93], [0.75, 1], [0, 1.01]] : [[0.9, -0.02], [0.88, 0.1], [0.74, 0.82], [0.68, 0.95], [0.5, 1.0], [0, 1.02]];
  const cab = cx.map(x => {
    const y0 = belt(x) - 0.02, y1 = Math.max(y0 + 0.01, roof(x)), w = width(x);
    const half = csec.map(([a, b]) => [x, y0 + (y1 - y0) * b, a * w]);
    return [...half, ...half.slice(0, -1).reverse().map(p => [p[0], p[1], -p[2]])];
  });
  const CC = cab[0].length, mid = (K.top[0] + K.top[1]) / 2 + (K.van ? 0 : 0.1);
  loft(m, cab, (i, j) => {
    const jj = j < CC / 2 ? j : CC - 2 - j, x = (cx[i] + cx[i + 1]) / 2, hgt = roof(x) - belt(x);
    let glass = false;
    if (K.van) glass = (jj === 1 && x > 1.25 && x < 2.0) || (jj >= 3 && x > K.top[1] + 0.15 && hgt > 0.15) || (o.windows && jj === 1 && x > -2.3 && x < 1.1 && Math.abs(x + 0.6) > 0.15);
    else if (jj === 1) glass = hgt > 0.14 && Math.abs(x - mid) > 0.07 && x > c0 + 0.2;
    else if (jj >= 3) glass = (x < K.top[0] || x > K.top[1]) && hgt > 0.06;
    if (glass) { m.set('#0c0f13', MAT.clear); return 'g'; }
    if (jj === 1 && !K.van && hgt > 0.14 && Math.abs(x - mid) <= 0.07) { m.set('#111', MAT.rubber); return 'k'; }
    m.set(col, MAT.paint); return 'p';
  });
  // dark underbody and arches
  m.set('#0d0d0e', MAT.rubber); m.box(-h + 0.3, K.sill - 0.04, -K.W * 0.8, h - 0.3, K.wr * 2 + 0.05, K.W * 0.8);
  for (const wx of [-K.wb, K.wb]) for (const s of [-1, 1]) wheel(m, wx, K.wr, s * (K.W - 0.13), K.wr, s, det > 1 ? 16 : 8);
  // lamps, grille, plates, mirrors, seams
  const fy = belt(h - 0.1), ry = belt(-h + 0.1), lit = o.lit ?? 0.3, fw = width(h) * 0.86;
  for (const s of [-1, 1]) {
    m.set('#fff4e0', MAT.glow, 0.3 + lit * 4); m.bevel(h - 0.16, fy - 0.2, s * fw * 0.68 - 0.17, h + 0.02, fy - 0.08, s * fw * 0.68 + 0.17, 0.03);
    m.set('#c01008', MAT.glow, 0.25 + lit * 2.5); m.bevel(-h - 0.02, ry - 0.24, s * fw * 0.7 - 0.16, -h + 0.12, ry - 0.1, s * fw * 0.7 + 0.16, 0.03);
    if (det > 1) {
      m.set(col, MAT.paint); m.bevel(c1 - 0.3, belt(c1) + 0.02, s > 0 ? K.W * 0.86 : -K.W - 0.14, c1 - 0.18, belt(c1) + 0.14, s > 0 ? K.W + 0.14 : -K.W * 0.86, 0.03);
      m.set('#0e0e10', MAT.rubber);
      const seams = K.van ? [1.2, 0.0, -1.2] : [mid, c1 - 0.15, K.top[0] + 0.05];
      for (const x of seams) { const z = s * (width(x) + 0.004), top = K.van ? 2.2 : belt(x) - 0.06; m.box(x - 0.008, K.sill + 0.15, z - 0.004, x + 0.008, Math.min(top, belt(x)), z + 0.004); }
      m.set(scalec(col, 0.6), MAT.chrome); for (const x of seams.slice(0, 2)) m.box(x + 0.1, belt(x) - 0.16, s * width(x) - 0.01, x + 0.26, belt(x) - 0.13, s * width(x) + 0.015);
    }
  }
  m.set('#101113', MAT.rubber); m.box(h - 0.05, fy - 0.24, -fw * 0.4, h + 0.05, fy - 0.1, fw * 0.4); m.box(h - 0.1, K.sill + 0.08, -fw * 0.7, h + 0.04, K.sill + 0.2, fw * 0.7);
  m.set('#c8c8c0', MAT.matte); m.box(-h - 0.05, ry - 0.42, -0.25, -h + 0.02, ry - 0.3, 0.25);
  if (o.taxi) { m.set('#f0e6c0', MAT.glow, 1.2); m.bevel(-0.5, roof(-0.4) - 0.02, -0.3, -0.25, roof(-0.4) + 0.16, 0.3, 0.03); }
  if (K.van) { m.set('#1a1a1c', MAT.rubber); m.box(-h - 0.08, K.sill, -K.W * 0.95, -h + 0.2, K.sill + 0.2, K.W * 0.95); m.set('#0c0f13', MAT.clear); m.box(-h - 0.03, 1.5, -0.8, -h + 0.05, 2.1, -0.1); m.box(-h - 0.03, 1.5, 0.1, -h + 0.05, 2.1, 0.8); }
  return m;
}
export const CAR_COLS = ['#1b1d21', '#8a8d92', '#2a3340', '#5a5e63', '#b9bbbd', '#4a1a1a', '#23282a', '#3d4650', '#6e6a62'];
export const CAR_KINDS = ['sedan', 'hatch', 'suv', 'sedan'];
