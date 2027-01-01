// Hand-built fittings of the pit. Each function adds to a Builder in local space.
import { L } from './build.js';
import { rng } from '../coal.js';

const PI = Math.PI, H = PI / 2;
export const WOOD = [0.62, 0.58, 0.55], WOOD_D = [0.42, 0.39, 0.37], IRON = [0.6, 0.6, 0.62], IRON_D = [0.36, 0.36, 0.38];

export function lantern(b, x, y, z, o = {}) {
  // caged electric bulkhead or hanging oil lamp; origin at the bulb
  const glow = o.glow || [1.0, 0.62, 0.28];
  b.push(x, y, z, o.ry || 0);
  if (o.kind === 'oil') {
    b.mat(L.iron, [0.9, 0.7, 0.4], 0.45, 0.6);
    b.lathe([[0, -0.2], [0.07, -0.2], [0.085, -0.17], [0.085, -0.1], [0.05, -0.08], [0, -0.08]], 0, 0, 0, { n: 10 });
    b.lathe([[0.06, 0.08], [0.065, 0.1], [0.03, 0.15], [0.03, 0.19], [0, 0.2]], 0, 0, 0, { n: 10 });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + 0.4; b.cyl(0.006, 0.18, Math.cos(a) * 0.058, 0, Math.sin(a) * 0.058, { n: 4, open: true }); }
    b.tube([[-0.05, 0.12, 0], [-0.06, 0.26, 0], [0, 0.31, 0], [0.06, 0.26, 0], [0.05, 0.12, 0]], 0.006, { n: 4 });
    b.mat(L.flat, glow, 0.3, 0, o.emit ?? 5);
    b.ball(0.04, 0, 0, 0, { sy: 1.5, n: 8 });
  } else {
    b.mat(L.iron, IRON_D, 0.5, 0.5);
    b.lathe([[0.075, 0.06], [0.08, 0.08], [0.05, 0.13], [0.02, 0.15], [0.02, 0.2], [0, 0.2]], 0, 0, 0, { n: 10 });
    if (o.shade) { b.mat(L.iron, [0.25, 0.32, 0.28], 0.5, 0.3); b.lathe([[0.24, 0.02], [0.23, 0.035], [0.07, 0.13], [0.03, 0.15]], 0, 0, 0, { n: 14 }); b.mat(L.flat, [0.5, 0.45, 0.4], 0.6, 0, 0.25); b.lathe([[0.03, 0.14], [0.07, 0.12], [0.225, 0.022]], 0, 0, 0, { n: 14 }); }
    b.mat(L.iron, IRON_D, 0.5, 0.5);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2; const c = Math.cos(a), s = Math.sin(a); b.tube([[c * 0.07, 0.07, s * 0.07], [c * 0.075, -0.03, s * 0.075], [c * 0.04, -0.11, s * 0.04], [0, -0.125, 0]], 0.006, { n: 3, segs: 5 }); }
    b.mat(L.flat, glow, 0.3, 0, o.emit ?? 7);
    b.ball(0.048, 0, -0.01, 0, { sy: 1.35, n: 10 });
  }
  if (o.cord) { b.mat(L.flat, [0.02, 0.02, 0.02], 0.6); const t = o.kind === 'oil' ? 0.3 : 0.18; b.cyl(0.008, o.cord, 0, t + o.cord / 2, 0, { n: 4, open: true }); }
  b.pop();
}

export function crate(b, x, y, z, s = 0.6, ry = 0, o = {}) {
  const w = o.w || s, h = o.h || s, d = o.d || s;
  b.push(x, y + h / 2, z, ry, o.rx || 0, o.rz || 0);
  b.mat(L.wood, o.col || WOOD, 0.85);
  b.box(w - 0.03, h - 0.03, d - 0.03);
  b.mat(L.wood, WOOD_D, 0.85);
  const t = 0.07 * Math.max(0.7, s / 0.6), e = 0.012;
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) b.box(w + e, t, t, 0, sy * (h / 2 - t / 2), sz * (d / 2 - t / 2 + 0.004));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(t, h - t * 2, t, sx * (w / 2 - t / 2 + 0.004), 0, sz * (d / 2 - t / 2 + 0.004));
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) b.box(t, t, d - t * 2 + 0.01, sx * (w / 2 - t / 2 + 0.004), sy * (h / 2 - t / 2), 0);
  b.pop();
}

export function barrel(b, x, y, z, o = {}) {
  const r = o.r || 0.3, h = o.h || 0.9;
  b.push(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0);
  if (o.drum) {
    b.mat(L.iron, o.col || [0.5, 0.3, 0.22], 0.6, 0.4);
    b.lathe([[0, 0], [r, 0], [r, 0], [r, h * 0.32], [r * 1.04, h * 0.33], [r, h * 0.35], [r, h * 0.65], [r * 1.04, h * 0.66], [r, h * 0.68], [r, h], [r, h], [r * 0.95, h * 0.98], [0, h * 0.98]], 0, 0, 0, { n: 16 });
  } else {
    b.mat(L.wood, o.col || WOOD, 0.8);
    const pr = [];
    for (let i = 0; i <= 6; i++) { const t = i / 6; pr.push([r * (0.84 + 0.16 * Math.sin(t * PI)), t * h]); }
    b.lathe(pr, 0, 0, 0, { n: 16, uvs: 1.2 });
    b.mat(L.wood, WOOD_D, 0.9);
    if (o.open) { b.lathe([[r * 0.84, h], [r * 0.78, h], [r * 0.8, h - 0.15]], 0, 0, 0, { n: 16 }); b.mat(L.flat, [0.01, 0.012, 0.012], 0.05); b.lathe([[r * 0.8, h - 0.1], [0, h - 0.1]], 0, 0, 0, { n: 16 }); }
    else b.lathe([[r * 0.84, h], [r * 0.8, h - 0.03], [0, h - 0.03]], 0, 0, 0, { n: 16 });
    b.mat(L.iron, IRON_D, 0.6, 0.5);
    for (const t of [0.12, 0.3, 0.7, 0.88]) { const rr = r * (0.84 + 0.16 * Math.sin(t * PI)) + 0.006; b.lathe([[rr, t * h - 0.025], [rr, t * h + 0.025]], 0, 0, 0, { n: 16 }); }
  }
  b.pop();
}

export function sack(b, x, y, z, ry = 0, s = 1, col = [0.3, 0.25, 0.18]) {
  b.push(x, y, z, ry, 0, 0, s);
  b.mat(L.cloth, col, 1);
  b.grid(14, 8, (u, v) => {
    const a = u * PI * 2, ph = (v - 0.5) * PI, e = (q) => Math.sign(q) * Math.abs(q) ** 0.6;
    const r = Math.cos(ph) ** 0.7, w = 1 + 0.05 * Math.sin(a * 5 + x * 3 + v * 4);
    return [e(Math.cos(a)) * 0.36 * r * w, 0.12 + Math.sin(ph) * 0.13, e(Math.sin(a)) * 0.24 * r * w];
  }, { wrap: true, flip: true, uv: [1, 0.5] });
  b.pop();
}

// A mine tub on four wheels. Local +z is along the track.
export function tub(b, x, y, z, ry = 0, o = {}) {
  b.push(x, y, z, ry, o.rx || 0, o.rz || 0);
  const w = 0.95, l = 1.5, y0 = 0.38, h = 0.72;
  b.mat(L.iron, IRON_D, 0.6, 0.5);
  b.box(0.7, 0.1, l + 0.1, 0, y0 - 0.04, 0);
  for (const sz of [-1, 1]) {
    b.box(0.3, 0.14, 0.12, 0, y0 - 0.04, sz * (l / 2 + 0.1));
    b.cyl(0.03, 0.86, 0, 0.17, sz * 0.42, { rz: H, n: 6 });
    for (const sx of [-1, 1]) {
      b.push(sx * 0.33, 0.17, sz * 0.42, 0, 0, H);
      b.mat(L.iron, IRON, 0.5, 0.6);
      b.lathe([[0, -0.04], [0.06, -0.04], [0.07, -0.02], [0.13, -0.02], [0.15, -0.035], [0.17, -0.03], [0.17, 0.0], [0.19, sx * 0.0 + 0.01], [0.15, 0.035], [0.13, 0.02], [0.07, 0.02], [0.05, 0.05], [0, 0.05]], 0, 0, 0, { n: 14 });
      b.pop();
      b.mat(L.iron, IRON_D, 0.6, 0.5);
    }
  }
  // body: flared box
  const body = o.wood ? [L.wood, WOOD] : [L.iron, o.col || [0.55, 0.42, 0.36]];
  b.mat(body[0], body[1], 0.7, o.wood ? 0 : 0.35);
  const tw = w / 2, tl = l / 2, bw = tw * 0.78, bl = tl * 0.9;
  const ring = (k, inset = 0) => { const a = bw + (tw - bw) * k - inset, c = bl + (tl - bl) * k - inset, yy = y0 + h * k; return [[-a, yy, -c], [a, yy, -c], [a, yy, c], [-a, yy, c]]; };
  const lo = ring(0), hi = ring(1), li = ring(0.05, 0.03), hj = ring(1, 0.03);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, len = i % 2 ? l : w;
    b.quad(lo[j], lo[i], hi[i], hi[j], [0, 0, len, h]);
    b.quad(li[i], li[j], hj[j], hj[i], [0, 0, len, h]);
    b.quad(hi[j], hi[i], hj[i], hj[j], [0, 0, len, 0.05]);
  }
  b.quad(li[3], li[2], li[1], li[0]);
  b.quad(lo[0], lo[1], lo[2], lo[3]);
  b.mat(L.iron, IRON_D, 0.6, 0.5);
  for (let i = 0; i < 4; i++) {
    b.strut(hi[i], hi[(i + 1) % 4], 0.05, 0.05, { segs: 1 });
    b.strut(lo[i], hi[i], 0.05, 0.05, { segs: 1 });
  }
  for (const sx of [-1, 1]) for (const k of [-0.3, 0.3]) b.strut([sx * (bw + 0.012), y0, k * l], [sx * (tw + 0.012), y0 + h, k * l * 1.08], 0.03, 0.07, { segs: 1 });
  if (o.fill) heap(b, 0, y0 + h - 0.12, 0, tw * 0.95, tl * 0.95, 0.28 * o.fill, 26, 3);
  b.pop();
}

export function heap(b, x, y, z, rx, rz, h, n = 30, seed = 1, layer = L.coal) {
  const r = rng(seed);
  b.mat(layer, layer === L.coal ? [1, 1, 1] : [0.6, 0.6, 0.6], layer === L.coal ? 0.6 : 0.9);
  b.grid(10, 5, (u, v) => { const a = u * PI * 2, k = 1 - v; return [x + Math.cos(a) * rx * k, y + h * Math.sin(v * H) * 0.85 - 0.03, z + Math.sin(a) * rz * k]; }, { wrap: true, flip: true, uv: [3, 1] });
  for (let i = 0; i < n; i++) {
    const a = r() * PI * 2, k = Math.sqrt(r()) * 0.95, s = (0.05 + r() * 0.09) * Math.min(1.6, Math.max(0.7, rx * 1.6));
    b.rock(s, x + Math.cos(a) * rx * k, y + h * Math.cos(k * H) * 0.85, z + Math.sin(a) * rz * k, { seed: seed * 10 + i, n: 6, m: 4, ry: r() * 6, rx: r() * 3 });
  }
}

export function pickaxe(b, o = {}) {
  // handle along +y from the grip at origin; head at the top, points along ±z
  const len = o.len || 0.85;
  b.mat(L.wood, [0.95, 0.8, 0.62], 0.6);
  b.lathe([[0, -0.12], [0.022, -0.12], [0.024, -0.1], [0.018, -0.02], [0.017, len * 0.5], [0.02, len - 0.08], [0.024, len], [0, len + 0.01]], 0, 0, 0, { n: 8, sz: 1.25 });
  b.mat(L.cloth, [0.16, 0.12, 0.1], 0.9);
  b.cyl(0.022, 0.16, 0, 0.0, 0, { n: 8, sz: 1.25, open: true });
  const tier = o.tier || 0;
  b.mat(L.iron, tier >= 2 ? [0.8, 0.8, 0.85] : [0.5, 0.48, 0.47], tier >= 2 ? 0.4 : 0.6, 0.6);
  const hy = len - 0.04, span = 0.27 + tier * 0.015;
  b.box(0.046, 0.07, 0.075, 0, hy, 0);
  for (const s of [1, -1]) {
    const sp = s > 0 ? span : span * 0.85;
    b.grid(4, 6, (u, v) => {
      const a = u * PI * 2 + PI / 4, k = (1 - v) ** 0.8, th = 0.02 * k + 0.002, tv = 0.03 * k + 0.002;
      const flat = s < 0 && v > 0.6 ? 1.8 : 1;
      return [Math.cos(a) * th * flat, hy - v * v * 0.09 + Math.sin(a) * tv * (s < 0 ? 1 / flat : 1), s * (0.03 + v * sp)];
    }, { flip: s < 0, uv: [0.1, 0.2] });
  }
}

export function shovel(b, x, y, z, ry, rx, rz) {
  b.push(x, y, z, ry, rx, rz);
  b.mat(L.wood, [0.8, 0.68, 0.55], 0.7);
  b.cyl(0.018, 1.0, 0, 0.75, 0, { n: 6 });
  b.box(0.13, 0.03, 0.03, 0, 1.3, 0);
  b.mat(L.iron, IRON, 0.5, 0.6);
  b.grid(4, 4, (u, v) => { const w = 0.13 * (v < 0.3 ? 0.5 + v * 1.6 : 1); const px = (u - 0.5) * 2; return [px * w, v * 0.3, px * px * 0.03 - v * 0.03]; }, { uv: [0.3, 0.3] });
  b.grid(4, 4, (u, v) => { const w = 0.13 * (v < 0.3 ? 0.5 + v * 1.6 : 1); const px = (u - 0.5) * 2; return [px * w, v * 0.3, px * px * 0.03 - v * 0.03 - 0.004]; }, { uv: [0.3, 0.3], flip: true });
  b.pop();
}

export function wheel(b, r, x, y, z, o = {}) {
  // in local XY plane after rotation; axis along local y before tilt
  b.push(x, y, z, o.ry || 0, o.rx ?? H, o.rz || 0);
  const n = o.n || 20, t = o.t || r * 0.08;
  const pts = []; for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2; pts.push([Math.cos(a) * r, 0, Math.sin(a) * r]); }
  b.tube(pts, t, { closed: true, n: 6, segs: n * 2 });
  const sp = o.spokes || 6;
  for (let i = 0; i < sp; i++) { const a = (i / sp) * PI * 2; b.box(r, t, t, Math.cos(a) * r / 2, 0, Math.sin(a) * r / 2, -a); }
  b.cyl(r * 0.16, t * 3, 0, 0, 0, { n: 10 });
  b.pop();
}
