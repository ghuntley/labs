// Scenery models, each built in place on a Kit.
import { col, mixc, mulc } from './kit.js';
import { rng, noise, sstep, lerp, clamp, TAU } from '../util.js';

export const WOOD = '#9a6a40', WOOD_D = '#6b4528', WOOD_L = '#c49a68', WOOD_G = '#a89880';
const jit = (c, R, k = 0.12) => mulc(c, 1 + (R() - 0.5) * 2 * k);

// ------------------------------------------------------------------ nature
export function palm(k, p, y0) {
  const R = rng(p.seed * 1000), H = p.h, dx = Math.sin(p.dir), dz = Math.cos(p.dir);
  const pts = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6, o = p.lean * (t * t * 0.6 + t * 0.4) * 1.3; pts.push([p.x + dx * o + Math.sin(t * 3 + p.seed) * 0.12, y0 - 0.4 + t * (H + 0.4), p.z + dz * o]); }
  const top = pts[6];
  const swayAt = y => Math.pow(clamp((y - y0) / H, 0, 1.2), 2) * 0.22;
  k.swayF = (x, y) => swayAt(y);
  const bark = jit('#9c8468', R);
  k.mat((x, y, z, u, v, w) => mulc(mixc(bark, '#6e5c48', sstep(1.5, 0, w.y - y0)), 0.9 + 0.2 * noise(w.y * 2, p.seed)), 'bark', { s: 1.2 });
  k.tube(pts, t => lerp(0.3, 0.17, t) + 0.16 * Math.max(0, 1 - t * 9) + 0.015 * Math.sin(t * 60), 9, { sub: 16, caps: false, su: 1.5 });
  // crown
  k.mat('#6f6a3a', 'bark'); k.ball(top[0], top[1], top[2], 0.3, 0.38, 0.3, 8);
  k.mat(jit('#6b4a2a', R), 'skin', { r: 0.6 });
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + p.seed; k.ball(top[0] + Math.cos(a) * 0.3, top[1] - 0.3 - (i % 2) * 0.1, top[2] + Math.sin(a) * 0.3, 0.17, 0.19, 0.17, 7); }
  const nf = k.detail < 0.7 ? 7 : 10, base = swayAt(top[1]);
  const green = mixc('#4f9a2e', '#7aa832', R());
  for (let f = 0; f < nf; f++) {
    const a = (f / nf) * TAU + R() * 0.4, tier = f % 2, L = R.range(3.0, 4.0) * (tier ? 0.85 : 1) * (0.7 + H * 0.04);
    const up = tier ? R.range(0.7, 1.1) : R.range(0.25, 0.6), droop = R.range(1.0, 1.5);
    const cx = Math.cos(a), cz = Math.sin(a), sx = -cz, sz = cx;
    const dead = f === 3 && R() < 0.5;
    const c0 = dead ? col('#a08a48') : mulc(green, R.range(0.85, 1.1));
    const spine = t => { const o = t * L, h = (up * t - droop * t * t * 0.75) * L * 0.6 - (dead ? t * 2 : 0); return [top[0] + cx * o, top[1] + 0.15 + h, top[2] + cz * o]; };
    k.swayF = (x, y, z) => base + Math.hypot(x - top[0], z - top[2]) * 0.07;
    k.mat((x, y, z, u, v) => mixc(mulc(c0, 0.7), mixc(c0, '#c8d860', 0.35), v), 'leaf', { r: 0.6, f: 1 });
    // leaflets as separate tapered blades along the rib
    const nl = k.detail < 0.7 ? 8 : 13;
    for (let i = 0; i < nl; i++) {
      const t = 0.08 + (i / nl) * 0.9, s0 = spine(t), s1 = spine(Math.min(1, t + 0.9 / nl * 1.7));
      const w = Math.sin(Math.PI * (0.12 + t * 0.86)) * 0.95 * (L / 3.5);
      for (const sd of [1, -1]) {
        const tip = [s0[0] + (sx * sd * w) + cx * w * 0.55, s0[1] - w * (0.35 + t * 0.3), s0[2] + (sz * sd * w) + cz * w * 0.55];
        const mid = [lerp(s0[0], tip[0], 0.5), lerp(s0[1], tip[1], 0.5) + 0.12, lerp(s0[2], tip[2], 0.5)];
        const mid2 = [mid[0] + (s1[0] - s0[0]) * 0.9, mid[1] + (s1[1] - s0[1]) * 0.9, mid[2] + (s1[2] - s0[2]) * 0.9];
        blade(k, s0, s1, mid, mid2, tip, t);
      }
    }
  }
  k.swayF = null;
}
// two-sided leaf blade with up-facing soft normals
function blade(k, a, b, m1, m2, tip, t) {
  for (const f of [1, -1]) {
    const ny = f > 0 ? 1 : 0.6;
    const i = k.v(a[0], a[1], a[2], 0, ny, 0.01, 0.5, t * 0.5);
    k.v(b[0], b[1], b[2], 0, ny, 0.01, 0.5, t * 0.5 + 0.05);
    k.v(m1[0], m1[1], m1[2], (tip[0] - a[0]) * 0.5, ny, (tip[2] - a[2]) * 0.5, 0.1, 0.5 + t * 0.3);
    k.v(m2[0], m2[1], m2[2], (tip[0] - a[0]) * 0.5, ny, (tip[2] - a[2]) * 0.5, 0.9, 0.5 + t * 0.3);
    k.v(tip[0], tip[1], tip[2], (tip[0] - a[0]) * 0.7, ny, (tip[2] - a[2]) * 0.7, 0.5, 1);
    if (f > 0) { k.quad(i, i + 1, i + 3, i + 2); k.tri(i + 2, i + 3, i + 4); } else { k.quad(i, i + 2, i + 3, i + 1); k.tri(i + 2, i + 4, i + 3); }
  }
}

export function rock(k, x, y, z, s, seed, o = {}) {
  const R = rng(seed * 977), sy = o.sy ?? R.range(0.6, 0.9), sx = R.range(0.9, 1.3);
  const base = mixc(o.c || '#9a8c80', '#b0a090', R() * 0.6), moss = o.moss ?? (y > 1.5 ? 0.7 : 0.15);
  const cuts = Array.from({ length: 5 }, () => { const a = R() * TAU, e = R.range(-0.2, 1.2); return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e), R.range(0.62, 0.85)]; });
  k.mat((lx, ly, lz, u, v, w, n) => {
    let c = mulc(base, 0.75 + 0.4 * noise(w.x * 0.8 + w.y, w.z * 0.8) );
    c = mixc(c, '#5d8a34', sstep(0.55, 0.9, n.y) * moss * sstep(0.3, 0.6, noise(w.x * 1.3, w.z * 1.3)));
    c = mulc(c, lerp(0.55, 1, sstep(-0.2, 0.9, w.y)) );
    return mulc(c, lerp(0.7, 1, sstep(y - 0.2, y + s * 0.6, w.y)));
  }, 'rock', { s: 0.45, r: 0.9 });
  k.push(x, y + s * sy * 0.25, z, o.rot ?? R() * TAU);
  k.blob(0, 0, 0, s * sx, s * sy, s, { n: o.n ?? (s > 1.5 ? 16 : 11), amp: 0.22, f: 1.3, seed, floor: -s * sy * 0.6, su: s * 5, sv: s * 2.5,
    k: (dx, dy, dz) => { let m = 1.15; for (const c of cuts) { const d = dx * c[0] + dy * c[1] + dz * c[2]; if (d > 0.05) m = Math.min(m, c[3] / d * 1.1); } return m; } });
  k.pop();
}

export function bush(k, b, y) {
  const R = rng(b.seed * 313), s = b.s;
  if (b.kind === 2) return fern(k, b.x, y, b.z, s * 1.2, R);
  const g = mixc('#3f7f2f', '#6aa83a', R());
  k.swayF = (x, yy) => Math.max(0, yy - y) * 0.04;
  const n = 3 + Math.floor(R() * 3);
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = i ? s * 0.6 : 0, r = s * (i ? R.range(0.45, 0.65) : 0.75), cy = y + r * 0.55;
    k.mat((lx, ly, lz, u, v, w) => mulc(mixc(g, '#a8c850', sstep(cy, cy + r, w.y) * 0.4), lerp(0.5, 1.1, sstep(y - 0.1, y + s * 1.2, w.y))), 'foliage', { s: 0.8, f: 1, r: 0.85 });
    k.blob(b.x + Math.cos(a) * d, cy, b.z + Math.sin(a) * d, r, r * 0.85, r, { n: 9, amp: 0.3, seed: b.seed + i, soft: true, lift: 0.3, su: 3, sv: 2 });
  }
  if (b.kind === 1) {
    const fc = R.pick(['#ff4f7a', '#ffcf33', '#ff7a3a', '#f5f0ff', '#d070ff']);
    k.mat(fc, 'flat', { r: 0.6 });
    for (let i = 0; i < 9; i++) { const a = R() * TAU, e = R.range(0.2, 1.3), r = s * 0.85; k.ball(b.x + Math.cos(a) * Math.cos(e) * r, y + s * 0.4 + Math.sin(e) * r * 0.75, b.z + Math.sin(a) * Math.cos(e) * r, 0.09, 0.07, 0.09, 5); }
  }
  k.swayF = null;
}
export function fern(k, x, y, z, s, R, c = '#4c9a35') {
  const n = 7;
  k.swayF = (wx, wy) => Math.max(0, wy - y) * 0.08;
  k.mat((lx, ly, lz, u, v) => mixc(mulc(c, 0.55), mixc(c, '#b5d860', 0.4), v), 'leaf', { f: 1, r: 0.6 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + R(), L = s * R.range(0.9, 1.4), cx = Math.cos(a), cz = Math.sin(a), up = R.range(0.8, 1.3);
    k.sheet(2, 4, (u, v) => { const w = Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.05)) * 0.28 * s * (u - 0.5) * 2; const o = v * L; return [x + cx * o - cz * w, y + (up * v - v * v * 0.9) * L + Math.abs(w) * 0.4, z + cz * o + cx * w]; }, { normal: () => [cx * 0.4, 1, cz * 0.4] });
  }
  k.swayF = null;
}

export function tuft(k, R, c = '#6aa83a', h = 0.45, n = 7) {
  k.swayF = (x, y) => y * 0.25;
  k.mat((x, y) => mixc(mulc(c, 0.5), mixc(c, '#d0d870', 0.45), clamp(y / h, 0, 1)), 'flat', { f: 1, r: 0.8 });
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = R() * 0.18, bx = Math.cos(a) * d, bz = Math.sin(a) * d, hh = h * R.range(0.6, 1.2), lean = R.range(0.1, 0.3), w = 0.035;
    const ca = Math.cos(a + 1), sa = Math.sin(a + 1), tx = bx + Math.cos(a) * lean, tz = bz + Math.sin(a) * lean;
    for (const f of [1, -1]) {
      const i0 = k.v(bx - ca * w, -0.05, bz - sa * w, 0, 1, 0, 0, 0); k.v(bx + ca * w, -0.05, bz + sa * w, 0, 1, 0, 1, 0);
      k.v(lerp(bx, tx, 0.4) + ca * w * 0.7, hh * 0.55, lerp(bz, tz, 0.4) + sa * w * 0.7, 0, 1, 0, 1, 0.5); k.v(lerp(bx, tx, 0.4) - ca * w * 0.7, hh * 0.55, lerp(bz, tz, 0.4) - sa * w * 0.7, 0, 1, 0, 0, 0.5);
      k.v(tx, hh, tz, 0, 1, 0, 0.5, 1);
      if (f > 0) { k.quad(i0, i0 + 1, i0 + 2, i0 + 3); k.tri(i0 + 3, i0 + 2, i0 + 4); } else { k.quad(i0, i0 + 3, i0 + 2, i0 + 1); k.tri(i0 + 3, i0 + 4, i0 + 2); }
    }
  }
  k.swayF = null;
}

export function broadleaf(k, x, y, z, s, seed) {
  // a rounder jungle tree for the interior
  const R = rng(seed * 71);
  k.mat('#7a6450', 'bark'); k.swayF = (wx, wy) => Math.max(0, wy - y) * 0.012;
  const top = [x + R.range(-0.5, 0.5), y + 3.2 * s, z + R.range(-0.5, 0.5)];
  k.tube([[x, y - 0.5, z], [x, y + 1.5 * s, z], top], t => (0.35 - t * 0.18) * s, 7, { caps: false });
  const g = mixc('#3d7f35', '#5f9a30', R());
  const blobs = [[top[0], top[1] + 0.8 * s, top[2], 2.1 * s]];
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + R(); const b = [top[0] + Math.cos(a) * 1.7 * s, top[1] + R.range(-0.2, 0.7) * s, top[2] + Math.sin(a) * 1.7 * s, R.range(1.3, 1.7) * s]; blobs.push(b); k.tube([[x, y + 2 * s, z], [lerp(x, b[0], 0.6), y + 2.8 * s, lerp(z, b[2], 0.6)], b], t => (0.16 - t * 0.1) * s, 5, { caps: false, sub: 4 }); }
  k.mat((lx, ly, lz, u, v, w) => mulc(mixc(g, '#b0c850', sstep(top[1], top[1] + 3 * s, w.y) * 0.45), lerp(0.55, 1.1, sstep(top[1] - 1.5 * s, top[1] + 2.5 * s, w.y))), 'foliage', { f: 1, s: 0.5 });
  for (const b of blobs) { k.blob(b[0], b[1], b[2], b[3], b[3] * 0.8, b[3], { n: 12, amp: 0.3, f: 2.2, seed: seed + b[0], soft: true, lift: 0.25, su: 9, sv: 5 }); }
  k.swayF = null;
}

// ------------------------------------------------------------------ small props
export function crate(k, x, y, z, s, rot, R = rng(s * 100 + x)) {
  k.push(x, y, z, rot);
  const c = jit(WOOD_L, R), d = mulc(c, 0.72), h = s / 2, t = s * 0.12;
  k.mat(c, 'planks', { s: 1.1 }).box(0, h, 0, s * 0.94, s * 0.94, s * 0.94);
  k.mat(d, 'wood');
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    k.box(a * (h - t / 2), h, b * (h - t / 2), t, s, t, 0.01);
    k.box(0, h + a * (h - t / 2), b * (h - t / 2), s, t, t * 1.02, 0.01);
    k.box(b * (h - t / 2), h + a * (h - t / 2), 0, t * 1.02, t, s, 0.01);
  }
  for (let i = 0; i < 4; i++) { k.push(0, h, 0, i * Math.PI / 2); k.push(0, 0, h - t * 0.3, 0, 0, Math.PI / 4); k.box(0, 0, 0, s * 1.15, t * 0.8, t * 0.4); k.pop(); k.pop(); }
  k.pop();
}
export function barrel(k, x, y, z, s = 1, c = '#8a5a34') {
  k.push(x, y, z, x * 3, 0, 0, s);
  const prof = [[0.3, 0], [0.36, 0.25], [0.385, 0.52], [0.36, 0.8], [0.3, 1.05]];
  k.mat(c, 'paint', { s: 1.3 }).lathe(prof, 14, { su: 2.4 });
  k.mat(mulc(c, 0.8), 'planks').disc(0, 1.0, 0, 0.29, 14);
  k.lathe([[0.3, 1.05], [0.27, 1.05], [0.27, 1.0]], 14);
  k.mat('#4a4a50', 'metal', { m: 0.7, r: 0.5 });
  for (const [yy, r] of [[0.14, 0.338], [0.36, 0.378], [0.7, 0.378], [0.92, 0.338]]) k.lathe([[r, yy - 0.03], [r + 0.012, yy - 0.02], [r + 0.012, yy + 0.02], [r, yy + 0.03]], 14);
  k.pop();
}
export function bucket(k, x, y, z, c = '#8fa0a8', fill) {
  k.push(x, y, z);
  k.mat(c, 'metal', { m: 0.6, r: 0.45 }).lathe([[0.001, 0], [0.15, 0], [0.2, 0.34], [0.185, 0.34], [0.14, 0.03]], 12);
  k.tube([[-0.2, 0.32, 0], [0, 0.52, 0.05], [0.2, 0.32, 0]], 0.008, 4);
  if (fill) k.mat(fill, 'flat', { r: 0.2 }).disc(0, 0.28, 0, 0.18, 12);
  k.pop();
}
export function ropeCoil(k, x, y, z, r = 0.3) {
  k.mat('#c8b088', 'rope', { s: 3 });
  const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * TAU * 4; pts.push([x + Math.cos(a) * r * (1 - t * 0.25), y + 0.04 + t * 0.16, z + Math.sin(a) * r * (1 - t * 0.25)]); }
  k.tube(pts, 0.04, 5, { smooth: false });
}
export function rope(k, a, b, sag = 0.3, r = 0.025) {
  k.mat('#c8b088', 'rope', { s: 4 });
  const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * sag, lerp(a[2], b[2], t)]); }
  k.tube(pts, r, 4, { sub: 8, caps: false });
}
export function lantern(k, x, y, z, s = 1) {
  k.push(x, y, z, 0, 0, 0, s);
  k.mat('#2e3238', 'metal', { m: 0.6, r: 0.5 });
  k.cyl(0, 0, 0, 0.11, 0.1, 0.05, 8); k.turned([[0.13, 0.3], [0.05, 0.38], [0.02, 0.42], [0, 0.42]], 8);
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + 0.78; k.rod([Math.cos(a) * 0.09, 0.05, Math.sin(a) * 0.09], [Math.cos(a) * 0.09, 0.3, Math.sin(a) * 0.09], 0.012, 0.012, 4, false); }
  k.push(0, 0.46, 0, 0, Math.PI / 2).torus(0, 0, 0, 0.05, 0.01, 8, 4).pop();
  k.mat('#ffc860', 'flat', { e: 3, f: 2 }).ball(0, 0.17, 0, 0.075, 0.11, 0.075, 8);
  k.pop();
}
export function torch(k, x, y, z) {
  k.mat((lx, ly) => (Math.floor(ly * 4) % 2 ? col('#b89a58') : col('#a88a4c')), 'wood');
  k.cyl(x, y - 0.3, z, 0.045, 0.04, 2.2, 6);
  k.mat('#5a4028', 'rope', { s: 4 }); for (let i = 0; i < 3; i++) k.cyl(x, y + 0.5 + i * 0.5, z, 0.052, 0.052, 0.05, 6);
  k.push(x, y + 1.85, z); k.mat('#7a5a30', 'thatch', { s: 3 }).lathe([[0.05, 0], [0.13, 0.12], [0.14, 0.25], [0.1, 0.3]], 8);
  k.mat('#2a2420', 'metal', { m: 0.5, r: 0.6 }).cyl(0, 0.28, 0, 0.09, 0.08, 0.08, 8); k.pop();
}
export function lifebuoy(k, x, y, z, ry, r = 0.35) {
  k.push(x, y, z, ry, Math.PI / 2);
  for (let i = 0; i < 8; i++) { k.push(0, 0, 0, (i * TAU) / 8); k.mat(i % 2 ? '#f4f0e6' : '#e8402a', 'cloth', { r: 0.6, s: 2 }).torus(0, 0, 0, r, r * 0.28, 4, 8, TAU / 8 + 0.01); k.pop(); }
  k.pop();
}
export function buoy(k, x, y, z, c, s = 1) {
  k.push(x, y, z, 0, 0, 0, s);
  k.mat(c, 'flat', { r: 0.35 }).ball(0, 0, 0, 0.22, 0.26, 0.22, 10);
  k.mat('#f4f0e6', 'flat', { r: 0.35 }).lathe([[0.222, -0.05], [0.228, 0], [0.222, 0.05]], 10);
  k.pop();
}
export function anchor(k, x, y, z, ry, s = 1, tilt = 0.3) {
  k.push(x, y, z, ry, 0, tilt, s);
  k.mat('#4a4448', 'metal', { m: 0.6, r: 0.6 });
  k.rod([0, 0, 0], [0, 1.6, 0], 0.06, 0.05); k.rod([-0.45, 1.35, 0], [0.45, 1.35, 0], 0.045);
  k.push(0, 1.72, 0, 0, Math.PI / 2).torus(0, 0, 0, 0.12, 0.03, 10, 5).pop();
  k.tube([[-0.6, 0.5, 0], [-0.4, 0.12, 0], [0, 0, 0], [0.4, 0.12, 0], [0.6, 0.5, 0]], 0.06, 6);
  for (const d of [-1, 1]) { k.push(d * 0.6, 0.5, 0, 0, 0, -d * 0.4); k.cyl(0, 0, 0, 0.14, 0, 0.28, 4); k.pop(); }
  k.pop();
}
export function ammoBox(k, x, y, z, ry, c = '#5a6b3a') {
  k.push(x, y, z, ry);
  k.mat(c, 'metal', { m: 0.3, r: 0.55 }).box(0, 0.16, 0, 0.6, 0.32, 0.3, 0.02);
  k.mat(mulc(c, 0.8), 'metal', { m: 0.3, r: 0.55 }).box(0, 0.33, 0, 0.63, 0.06, 0.33, 0.015);
  k.mat('#e8c040', 'flat').box(0, 0.17, 0.152, 0.3, 0.07, 0.01);
  k.mat('#222', 'metal', { m: 0.5 }).box(0, 0.375, 0, 0.2, 0.03, 0.04);
  k.pop();
}
export function simpleFish(k, x, y, z, L, ry, rx, c, c2 = '#e8eef0', rz = 0) {
  k.push(x, y, z, ry, rx, rz, L);
  k.mat((lx, ly) => mixc(c2, c, sstep(-0.08, 0.08, ly)), 'scales', { r: 0.35, s: 3 });
  k.push(0, 0, 0, 0, Math.PI / 2); // lathe +y -> +z
  k.lathe([[0.001, -0.4], [0.04, -0.36], [0.13, -0.15], [0.17, 0.05], [0.14, 0.25], [0.07, 0.38], [0.001, 0.42]], 8, { sx: 0.55, sz: 1 });
  k.pop();
  k.mat(mulc(c, 0.85), 'flat', { r: 0.5 }).slab([[-0.36, 0], [-0.58, 0.16], [-0.52, 0], [-0.58, -0.16]], 0.02);
  k.slab([[-0.1, 0.13], [0.12, 0.15], [-0.08, 0.26]], 0.015);
  k.mat('#111', 'flat', { r: 0.2 }); for (const s of [-1, 1]) k.ball(s * 0.065, 0.04, 0.27, 0.025, 0.025, 0.025, 5);
  k.pop();
}
export function bottle(k, x, y, z, c) {
  k.push(x, y, z); k.mat(c, 'flat', { r: 0.12, m: 0.2 }).lathe([[0.001, 0], [0.07, 0], [0.075, 0.02], [0.075, 0.2], [0.03, 0.28], [0.028, 0.38], [0.001, 0.38]], 8);
  k.mat('#f0e6c8', 'flat').cyl(0, 0.07, 0, 0.078, 0.078, 0.09, 8, false); k.pop();
}
export function stool(k, x, y, z) { k.mat(WOOD, 'wood'); k.cyl(x, y + 0.6, z, 0.24, 0.24, 0.06, 10); for (let i = 0; i < 3; i++) { const a = i * 2.1; k.rod([x + Math.cos(a) * 0.22, y, z + Math.sin(a) * 0.22], [x + Math.cos(a) * 0.13, y + 0.6, z + Math.sin(a) * 0.13], 0.03); } }
export function table(k, x, y, z, ry, w = 1.6, d = 0.9, h = 0.85) {
  k.push(x, y, z, ry); k.mat(WOOD_L, 'planks').box(0, h, 0, w, 0.07, d, 0.015); k.mat(WOOD_D, 'wood');
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(a * (w / 2 - 0.1), h / 2 - 0.1, b * (d / 2 - 0.1), 0.09, h + 0.2, 0.09);
  k.pop();
}
export function fence(k, pts, hAt, R, h = 1) {
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i], y = hAt(x, z);
    k.mat(jit(WOOD_G, R), 'wood').rod([x, y - 0.3, z], [x + R.range(-0.05, 0.05), y + h, z + R.range(-0.05, 0.05)], 0.07, 0.06, 6);
    if (i) { const [px, pz] = pts[i - 1], py = hAt(px, pz); rope(k, [px, py + h * 0.85, pz], [x, y + h * 0.85, z], 0.18); rope(k, [px, py + h * 0.45, pz], [x, y + h * 0.45, z], 0.12); }
  }
}
export function net(k, x, y, z, ry, w, h, c = '#d8ccb0') {
  k.push(x, y, z, ry); k.mat(c, 'rope');
  const n = Math.round(w / 0.3), m = Math.round(h / 0.3), P = (i, j) => { const u = i / n, v = j / m; return [(u - 0.5) * w, -v * h - Math.sin(u * Math.PI) * 0.25 * (1 - v * 0.5), Math.sin(u * Math.PI) * 0.15 * v + Math.sin(u * 9) * 0.03]; };
  k.swayF = (wx, wy, wz, lx, ly) => -ly * 0.05;
  for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) k.rod(P(i, j), P(i, j + 1), 0.012, 0.012, 3, false);
  for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) k.rod(P(i, j), P(i + 1, j), 0.012, 0.012, 3, false);
  for (let i = 1; i < n; i += 2) { const p = P(i, m); k.mat(i % 4 === 1 ? '#ff7a3a' : '#f0e0b0', 'flat', { r: 0.5 }).ball(p[0], p[1], p[2], 0.07, 0.07, 0.07, 6); }
  k.swayF = null; k.pop();
}
export function starfish(k, x, y, z, s, c, ry) {
  k.push(x, y, z, ry, -Math.PI / 2, 0, s); const pts = [];
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, r = i % 2 ? 0.07 : 0.2; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  k.mat(c, 'skin', { s: 4 }).extrude(pts, 0.05, 0.02); k.pop();
}
export function umbrella(k, x, y, z, c1, c2) {
  k.push(x, y, z, 0.4, 0.12);
  k.mat('#eee', 'wood').cyl(0, -0.3, 0, 0.03, 0.03, 2.7, 6);
  for (let i = 0; i < 8; i++) { k.mat(i % 2 ? c1 : c2, 'cloth', { s: 2 }); const f = (u, v) => { const a = ((i + u) / 8) * TAU, r = v * 1.5; return [Math.cos(a) * r, 2.45 - v * v * 0.5 - v * 0.15 - Math.sin(u * Math.PI) * 0.06 * v, -Math.sin(a) * r]; }; k.sheet(2, 3, f, { flip: true }); }
  k.pop();
}
export function chair(k, x, y, z, ry, c) {
  k.push(x, y, z, ry); k.mat(WOOD_L, 'wood');
  for (const s of [-0.3, 0.3]) { k.rod([s, 0, 0.5], [s, 0.9, -0.5], 0.025); k.rod([s, 0, -0.5], [s, 0.42, 0.45], 0.025); }
  k.mat((lx, ly, lz, u) => (Math.floor(u * 5) % 2 ? col('#f6f0e0') : col(c)), 'cloth');
  k.sheet(5, 6, (u, v) => { const zz = lerp(0.45, -0.48, v); return [(u - 0.5) * 0.58, 0.42 + Math.max(0, v - 0.45) * 0.85 - Math.sin(Math.min(1, v * 2) * Math.PI) * 0.12, zz]; });
  k.pop();
}
export function surfboard(k, x, y, z, ry, tilt, c1, c2) {
  k.push(x, y, z, ry, tilt);
  k.mat((lx, ly) => (Math.abs(lx) < 0.05 ? col(c2) : ly > 1.3 && ly < 1.5 ? col(c2) : col(c1)), 'flat', { r: 0.25 });
  k.grid(8, 12, (u, v) => { const a = u * TAU, w = 0.28 * Math.sin(Math.PI * Math.pow(v, 0.8)) + 0.01; return [Math.cos(a) * w, v * 2.1 - 0.2, -Math.sin(a) * 0.035 * (w / 0.28 + 0.2)]; }, { wrap: true });
  k.pop();
}

// ------------------------------------------------------------------ boats
export function hull(L, W, D, o = {}) {
  // along z, bow at +z. y=0 at the keel.
  const sheer = t => D * (1 + 0.35 * Math.pow(Math.abs(t - 0.45) * 2, 2) * (t > 0.45 ? 1.3 : 0.6));
  const half = t => W / 2 * Math.pow(Math.sin(Math.PI * clamp(t * (o.transom ? 0.75 : 1) + (o.transom ? 0.25 : 0), 0, 1)), 0.7) + 0.01;
  const f = (inset, drop = 0) => (u, v) => { const a = (u - 0.5) * Math.PI, w = Math.max(0.005, half(v) - inset), h = sheer(v); const sx = Math.sin(a); return [Math.sign(sx) * Math.pow(Math.abs(sx), 0.8) * w, inset + (h - inset) * (1 - Math.cos(a)) ** 1.3 - drop + (o.lift ? o.lift(v) : 0), (v - 0.5) * L * (1 - inset * 0.3)]; };
  return { f, sheer, half };
}
export function rowboat(k, c = '#2f8fa8', c2 = '#f2ead8') {
  const H = hull(4.4, 1.7, 0.75, { transom: true });
  const band = (a, b, cc) => { k.mat(cc, 'planks', { s: 1, r: 0.6 }); const f = H.f(0); k.grid(4, 12, (u, v) => f(lerp(a, b, u), v), { su: 1, sv: 4 }); };
  band(0, 0.07, '#d8452f'); band(0.07, 0.2, c2); band(0.2, 0.8, c); band(0.8, 0.93, c2); band(0.93, 1, '#d8452f');
  k.mat(WOOD_L, 'planks').grid(10, 12, H.f(0.06), { flip: true, su: 2, sv: 4 });
  // transom
  const tr = []; for (let i = 0; i <= 10; i++) { const p = H.f(0)(i / 10, 0); tr.push([p[0], p[1]]); }
  k.push(0, 0, -2.2); k.mat(c, 'planks').extrude(tr, 0.06); k.pop();
  for (const s of [0, 1]) { const pts = []; for (let i = 0; i <= 10; i++) pts.push(H.f(0.03)(s, i / 10)); k.mat(WOOD_D, 'wood').tube(pts, 0.045, 5, { sub: 12 }); }
  k.mat(WOOD, 'wood'); for (const v of [0.25, 0.5, 0.72]) k.box(0, 0.5, (v - 0.5) * 4.4, H.half(v) * 1.8, 0.05, 0.3);
  k.box(0, 0.16, -0.2, 0.8, 0.04, 2.6);
  for (const s of [-1, 1]) { k.rod([s * 0.3, 0.56, -1.2], [s * 0.15, 0.6, 1.2], 0.025, 0.025, 5); k.box(s * 0.3, 0.56, -1.4, 0.16, 0.03, 0.6); }
}

// ------------------------------------------------------------------ buildings
export function gableRoof(k, w, d, y, rise, over, c, tex = 'thatch', th = 0.18) {
  const hw = w / 2 + over, hd = d / 2 + over, sl = Math.hypot(hd, rise), ang = Math.atan2(rise, hd);
  for (const s of [1, -1]) {
    k.push(0, y + rise / 2 - (over * rise) / hd / 2 + 0.05, (s * hd) / 2, s > 0 ? 0 : Math.PI, ang);
    k.mat(c, tex, { s: tex === 'thatch' ? 0.6 : 0.7 }).box(0, 0, 0, hw * 2, th, sl + 0.1, 0.04);
    k.pop();
  }
  k.mat(mulc(c, 0.7), tex === 'thatch' ? 'thatch' : 'wood').rod([-hw - 0.02, y + rise + 0.08, 0], [hw + 0.02, y + rise + 0.08, 0], th * 0.8, th * 0.8, 6);
}
export function plankWall(k, x0, x1, y0, h, z, c, R, o = {}) {
  // individual vertical boards for a handmade silhouette
  const n = Math.max(1, Math.round((x1 - x0) / 0.32)), w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const cx = x0 + (i + 0.5) * w, hh = (typeof h === 'function' ? h(cx) : h) + R.range(-0.03, 0.03);
    if (o.hole && o.hole(cx)) { const [a, b] = o.hole(cx); k.mat(jit(c, R, 0.1), 'wood', { r: 0.75 }); if (a > 0.01) k.box(cx, y0 + a / 2, z, w - 0.015, a, 0.08); if (hh - b > 0.01) k.box(cx, y0 + (hh + b) / 2, z, w - 0.015, hh - b, 0.08); continue; }
    k.mat(jit(R() < 0.08 ? mixc(c, WOOD_G, 0.6) : c, R, 0.1), 'wood', { r: 0.75 }).box(cx, y0 + hh / 2, z + R.range(-0.01, 0.01), w - 0.015, hh, 0.08);
  }
}
