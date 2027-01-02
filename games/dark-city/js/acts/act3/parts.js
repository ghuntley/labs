// Pieces of architecture and ironwork shared by the sets of act 3.
// Wall pieces are drawn in the XY plane with the wall at z = 0 and the room toward +Z.
import { PI, TAU, H, arc, circle, rrect, archway, spline, bend, sag, lerp, mix, add, sub, norm, len, inset, noise } from './geo.js';
import { glow, col } from './kit.js';

// ---------------------------------------------------------------- mouldings, as [out, up] profiles of unit size
const sc = (p, d, h) => p.map(([a, b]) => [a * d, b * h]);
export const PROF = {
  skirt: (h = 0.18, d = 0.025) => sc([[1, 0], [1, 0.72], [0.6, 0.8], [0.7, 0.88], [0.3, 0.96], [0, 1]], d, h),
  cornice: (h = 0.2, d = 0.18) => sc([[0, 0], [0.15, 0], [0.15, 0.15], [0.3, 0.2], [0.4, 0.4], [0.6, 0.62], [0.85, 0.72], [0.85, 0.85], [1, 0.88], [1, 1]], d, h),
  rail: (h = 0.06, d = 0.03) => sc([[0, 0], [0.5, 0.1], [1, 0.4], [1, 0.7], [0.6, 1], [0, 1]], d, h),
  band: (h = 0.3, d = 0.1) => sc([[0, 0], [0.7, 0.05], [1, 0.2], [1, 0.8], [0.8, 1], [0, 1]], d, h),
  eave: (h = 0.8, d = 0.6) => sc([[0, 0], [0.12, 0.02], [0.12, 0.15], [0.25, 0.2], [0.3, 0.35], [0.8, 0.55], [0.85, 0.6], [0.85, 0.75], [1, 0.85], [1, 0.95], [0, 1]], d, h),
  cap: (w = 0.4, h = 0.12) => [[-w, 0], [0.05, 0], [0.05, h * 0.7], [0.02, h], [-w + 0.03, h], [-w, h * 0.7], [-w, 0]],
  // for mould(): [inward, out]
  casing: (w = 0.1, d = 0.03) => sc([[0, 0], [0, 0.7], [0.15, 1], [0.3, 0.7], [0.8, 0.5], [1, 0.6], [1, 0]], w, d),
  gilt: (w = 0.06, d = 0.04) => sc([[0, 0], [0.05, 0.6], [0.25, 1], [0.5, 0.7], [0.7, 0.8], [1, 0.4], [1, 0]], w, d),
};
// Moulding round a rectangle, growing outward from its edge.
export function surround(g, x0, y0, x1, y1, z, prof) {
  const w = Math.max(...prof.map(p => p[0]));
  g.mould([[x1 + w, y0 - w], [x1 + w, y1 + w], [x0 - w, y1 + w], [x0 - w, y0 - w]], prof, { z, out: [0, 0, 1] });
}
// The same for a doorway, open at the floor.
export function casing(g, x0, x1, y0, y1, z, prof) {
  const w = Math.max(...prof.map(p => p[0]));
  const rings = prof.map(([d, o]) => { const e = w - d; return [[x1 + e, y0, z + o], [x1 + e, y1 + e, z + o], [x0 - e, y1 + e, z + o], [x0 - e, y0, z + o]]; });
  g.grid(rings, { sharp: true, out: [0, 0, 1] });
}

// ---------------------------------------------------------------- walls
// A wall face from x0 to x1 with rectangular holes [[cx, w, y0, y1], ...].
export function holed(g, x0, x1, y0, y1, holes = [], z = 0, o = {}) {
  const xs = [...new Set([x0, x1, ...holes.flatMap(h => [h[0] - h[1] / 2, h[0] + h[1] / 2])])].filter(x => x >= x0 && x <= x1).sort((a, b) => a - b);
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1], m = (a + b) / 2; if (b - a < 1e-4) continue;
    let y = y0;
    for (const h of holes.filter(h => Math.abs(m - h[0]) < h[1] / 2).sort((p, q) => p[2] - q[2])) {
      if (h[2] > y) g.wall(a, y, b, Math.min(h[2], y1), z, o);
      y = Math.max(y, h[3]);
    }
    if (y < y1) g.wall(a, y, b, y1, z, o);
  }
}
// Runs of a wall between holes that reach down to height y.
export function runs(x0, x1, holes = [], y = 0) {
  const out = []; let x = x0;
  for (const h of holes.filter(h => h[2] <= y && h[3] > y).sort((a, b) => a[0] - b[0])) { if (h[0] - h[1] / 2 > x) out.push([x, h[0] - h[1] / 2]); x = Math.max(x, h[0] + h[1] / 2); }
  if (x < x1) out.push([x, x1]);
  return out;
}
// The four inner faces of a room, each in a frame where x runs left to right as seen from inside.
// fn(side, half, frame) ; side n (-z), s (+z), e (+x), w (-x). Returns nothing.
export function sides(g, x0, z0, x1, z1, fn, y = 0) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hw = (x1 - x0) / 2, hd = (z1 - z0) / 2;
  // u(world) maps a world coordinate along the wall to the frame's x
  const F = { n: [cx, z0, 0, hw, v => v - cx], s: [cx, z1, PI, hw, v => cx - v], e: [x1, cz, -H, hd, v => v - cz], w: [x0, cz, H, hd, v => cz - v] };
  for (const k in F) { const [x, z, yaw, half, u] = F[k]; g.at(x, y, z, yaw, () => fn(k, half, u)); }
}
// Raised or sunk panels along a wainscot.
export function panels(g, x0, x1, y0, y1, o = {}) {
  const L = x1 - x0; if (L < 0.3) return;
  const n = Math.max(1, Math.round(L / (o.w || 0.7))), w = L / n, st = o.stile || 0.08, d = o.d || 0.02;
  g.box(x0, y0, 0, x1, y1, d * 0.5, { skip: 'b', bev: 0 });
  if (g.min) return;
  g.box(x0, y0, 0, x1, y0 + st, d, { skip: 'b' }); g.box(x0, y1 - st, 0, x1, y1, d, { skip: 'b' });
  for (let i = 0; i <= n; i++) { const x = x0 + i * w; g.box(Math.max(x0, x - st / 2), y0 + st, 0, Math.min(x1, x + st / 2), y1 - st, d, { skip: 'btd', bev: 0 }); }
  if (g.hi) for (let i = 0; i < n; i++) {
    const a = x0 + i * w + st, b = a + w - 2 * st, c = y0 + st * 1.6, e = y1 - st * 1.6, k = 0.04;
    if (b - a < 0.1 || e - c < 0.1) continue;
    g.grid([[[a, c, d * 0.5], [b, c, d * 0.5], [b, e, d * 0.5], [a, e, d * 0.5], [a, c, d * 0.5]], [[a + k, c + k, d], [b - k, c + k, d], [b - k, e - k, d], [a + k, e - k, d], [a + k, c + k, d]]], { flat: true, out: [0, 0, 1] });
    g.wall(a + k, c + k, b - k, e - k, d, { edges: true });
  }
}

// ---------------------------------------------------------------- openings
// A sash window. o: lit (glow colour) or null, k, frame, sill, lintel, depth, panes [nx, ny], arch, blind 0..1, art
export function windowAt(g, x, y, w, h, o = {}) {
  const d = o.depth ?? 0.12, f = o.frame || 'paint#2a2c28', x0 = x - w / 2, x1 = x + w / 2, y1 = y + h;
  const z = o.flush ? 0.01 : -d;
  if (!o.flush && o.wall) g.use(o.wall, () => { // reveals
    g.quad([x0, y, 0], [x0, y, z], [x0, y1, z], [x0, y1, 0]); g.quad([x1, y, z], [x1, y, 0], [x1, y1, 0], [x1, y1, z]);
    g.quad([x0, y1, 0], [x0, y1, z], [x1, y1, z], [x1, y1, 0]); g.quad([x0, y, 0], [x1, y, 0], [x1, y, z], [x0, y, z]);
  });
  if (o.art) g.art(o.art, x, y + h / 2, z, w, h, { lit: o.k ?? 1, crop: o.crop });
  else if (o.lit) g.use(glow(o.lit, o.k ?? 1.2), () => g.wall(x0, y, x1, y1, z, { k: [1, 1, 0.55, 0.55] }));
  else if (o.glass !== false) g.use(o.glass || 'window', () => g.wall(x0, y, x1, y1, z));
  if (o.blind && !g.min) g.use(o.blindC || 'cloth#8a7a58', () => g.wall(x0, y1 - h * o.blind, x1, y1, z + 0.01));
  g.use(f, () => {
    const t = o.t || 0.05;
    if (g.min) return;
    g.frame(x0, y, x1, y1, z, z + 0.05, t, { bev: 0, skip: 'b' });
    const [nx, ny] = o.panes || [2, 2];
    for (let i = 1; i < nx; i++) g.box(x0 + w * i / nx - 0.015, y, z, x0 + w * i / nx + 0.015, y1, z + 0.035, { bev: 0, skip: 'btd' });
    for (let j = 1; j < ny; j++) g.box(x0, y + h * j / ny - 0.02, z, x1, y + h * j / ny + 0.02, z + 0.04, { bev: 0, skip: 'blr' });
  });
  if (o.stone !== false) g.use(o.stone || 'lime', () => {
    g.box(x0 - 0.08, y - 0.1, Math.min(z, 0), x1 + 0.08, y, 0.08, { skip: 'b' });
    if (o.lintel !== false) g.box(x0 - 0.1, y1, 0, x1 + 0.1, y1 + (o.lh || 0.2), 0.04, { skip: 'b' });
  });
}
// A panelled door leaf in XY, hinged side at x0.
export function leaf(g, x0, y0, w, h, o = {}) {
  const t = o.t || 0.045, z = o.z || 0, m = o.m || 'lacquer';
  g.use(m, () => {
    g.box(x0, y0, z - t / 2, x0 + w, y0 + h, z + t / 2 - 0.012, { bev: 0 });
    if (g.min) return;
    const st = 0.12, rows = o.rows || [[0.2, 0.85], [1.05, h - 0.14]], cols = o.cols || 2, cw = (w - st * (cols + 1)) / cols;
    for (const s of o.both ? [1, -1] : [1]) g.at(x0 + w / 2, y0, z, s > 0 ? 0 : PI, () => {
      const zz = t / 2 - 0.012, L = -w / 2;
      g.box(L, 0, zz, L + st, h, zz + 0.015, { skip: 'b' }); g.box(-L - st, 0, zz, -L, h, zz + 0.015, { skip: 'b' });
      let y = 0;
      for (const [a, b] of rows) { g.box(L + st, y, zz, -L - st, a, zz + 0.015, { skip: 'blr', bev: 0 }); for (let c = 1; c < cols; c++) { const xx = L + st + c * (cw + st) - st; g.box(xx, a, zz, xx + st, b, zz + 0.015, { skip: 'btd', bev: 0 }); } y = b; }
      g.box(L + st, y, zz, -L - st, h, zz + 0.015, { skip: 'blr', bev: 0 });
    });
  });
  if (o.knob !== false && !g.min) g.use('brass', () => { for (const s of o.both ? [1, -1] : [1]) g.aim([x0 + w - 0.08, y0 + 1, z + s * t / 2], [0, 0, s], () => g.lathe([[0.03, 0], [0.03, 0.005], [0.01, 0.01], [0.01, 0.035], [0.028, 0.045], [0.026, 0.06], [0, 0.068]], 0, 0, 0, { seg: 10 })); });
}
// A framed picture.
export function framed(g, it, x, y, w, h, o = {}) {
  const f = o.f || 0.05, d = o.d || 0.035, z = o.z || 0;
  g.use(o.m || 'lacquer', () => { if (g.hi) surround(g, x - w / 2, y - h / 2, x + w / 2, y + h / 2, z, PROF.gilt(f, d)); else g.frame(x - w / 2 - f, y - h / 2 - f, x + w / 2 + f, y + h / 2 + f, z, z + d, f, { skip: 'b' }); });
  if (o.mat) { g.use(o.matC || 'paperC', () => g.rect(x, y, z + 0.008, w, h)); g.art(it, x, y, z + 0.011, w - 2 * o.mat, h - 2 * o.mat, o); }
  else g.art(it, x, y, z + 0.01, w, h, o);
}

// ---------------------------------------------------------------- ironwork
// I-section along a line.
export function girder(g, a, b, w = 0.2, h = 0.3, o = {}) {
  const t = o.t || Math.max(0.015, w * 0.1);
  if (g.lo) return g.beam(a, b, w, h, { bev: 0, ...o });
  const d = sub(b, a), L = len(d), z = norm(d); let up = o.up || [0, 1, 0]; if (Math.abs(z[0] * up[0] + z[1] * up[1] + z[2] * up[2]) > 0.99) up = [0, 0, 1];
  const X = norm([up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]]), Y = [z[1] * X[2] - z[2] * X[1], z[2] * X[0] - z[0] * X[2], z[0] * X[1] - z[1] * X[0]];
  const M = g.M.clone().set(X[0], Y[0], z[0], a[0], X[1], Y[1], z[1], a[1], X[2], Y[2], z[2], a[2], 0, 0, 0, 1);
  g.in(M, () => {
    const W = w / 2, Hh = h / 2, s = t / 2;
    g.ext([[-W, -Hh], [W, -Hh], [W, -Hh + t], [s, -Hh + t], [s, Hh - t], [W, Hh - t], [W, Hh], [-W, Hh], [-W, Hh - t], [-s, Hh - t], [-s, -Hh + t], [-W, -Hh + t]], 0, L, { caps: o.caps ?? '' });
  });
}
// A flat truss between two chords. a0->a1 and b0->b1.
export function truss(g, a0, a1, b0, b1, n, t = 0.1, o = {}) {
  const q = { bev: 0, up: o.up };
  g.beam(a0, a1, t, t, q); g.beam(b0, b1, t, t, q);
  if (g.min) n = Math.max(1, n >> 1);
  for (let i = 0; i < n; i++) {
    const A = mix(a0, a1, i / n), B = mix(a0, a1, (i + 1) / n), C = mix(b0, b1, i / n), D = mix(b0, b1, (i + 1) / n), s = { ...q, skip: 'fb' };
    if (o.x) { g.beam(A, D, t * 0.6, t * 0.6, s); g.beam(C, B, t * 0.6, t * 0.6, s); }
    else if (i % 2) g.beam(C, B, t * 0.7, t * 0.7, s); else g.beam(A, D, t * 0.7, t * 0.7, s);
    if (o.posts) g.beam(A, C, t * 0.7, t * 0.7, s);
  }
}
// Railing along a path of [x, y, z] points on the floor.
export function railing(g, path, o = {}) {
  const h = o.h || 1, gap = o.gap || 0.14, t = o.t || 0.018;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], L = len(sub(b, a)), up = (p, k) => [p[0], p[1] + k, p[2]];
    g.beam(up(a, h), up(b, h), o.top || 0.05, o.topH || 0.04, { bev: 0 });
    g.beam(up(a, 0.1), up(b, 0.1), 0.03, 0.03, { bev: 0 });
    if (o.mid) g.beam(up(a, h * 0.55), up(b, h * 0.55), 0.025, 0.025, { bev: 0 });
    if (g.min) continue;
    const n = Math.max(1, Math.round(L / (g.lo ? gap * 2 : gap)));
    for (let j = 0; j <= n; j++) {
      if (j === n && i < path.length - 2) continue;
      const p = mix(a, b, j / n), post = j % (o.every || 10) === 0 || j === n, w = post ? 0.05 : t;
      g.box(p[0] - w / 2, p[1] + (post ? 0 : 0.1), p[2] - w / 2, p[0] + w / 2, p[1] + h, p[2] + w / 2, { bev: 0, skip: 'td' });
      if (o.spear && !post && g.hi) g.cyl(p[0], p[1] + h, p[2], 0.02, 0.1, { r2: 0, seg: 4, caps: '' });
    }
  }
}
export function ladder(g, x, y0, y1, z, w = 0.45) {
  for (const s of [-1, 1]) g.box(x + s * w / 2 - 0.02, y0, z - 0.025, x + s * w / 2 + 0.02, y1, z + 0.025, { bev: 0 });
  for (let y = y0 + 0.3; y < y1; y += g.lo ? 0.6 : 0.3) g.box(x - w / 2, y, z - 0.012, x + w / 2, y + 0.025, z + 0.012, { bev: 0, skip: 'lr' });
}
// Pipework with flanges.
export function pipe(g, pts, r = 0.06, o = {}) {
  g.tube(bend(pts, o.bend ?? r * 2.5, g.hi ? 4 : 2), r, { seg: o.seg || (r > 0.1 ? 12 : 8) });
  if (g.hi && o.flange !== false) for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = len(sub(b, a)), d = norm(sub(b, a)), n = Math.floor(L / (o.every || 2.5));
    for (let j = 0; j <= n; j++) { if (L < 0.6) break; const p = mix(a, b, (j + 0.5) / (n + 1)); g.aim(p, d, () => g.cyl(0, -0.02, 0, r * 1.45, 0.04, { seg: 10 })); }
  }
}
export function valve(g, x, y, z, r, dir = [0, 0, 1]) {
  g.aim([x, y, z], dir, () => { g.cyl(0, 0, 0, r * 0.15, r * 0.8, { seg: 6 }); g.use('paint#7a1e18', () => { g.ring(0, r * 0.8, 0, r, r * 0.12, { seg: 14 }); for (let i = 0; i < 3; i++) g.at(0, r * 0.8, 0, i * PI / 3, () => g.cc(0, 0, 0, r * 2, r * 0.12, r * 0.12, { bev: 0 })); }); });
}
// A toothed wheel in XY.
export function gear(g, R, th, teeth = 16, o = {}) {
  const p = [], d = o.depth || R * 0.12;
  for (let i = 0; i < teeth; i++) { const a = i / teeth * TAU, s = TAU / teeth; for (const [f, r] of [[0, R - d], [0.15, R], [0.45, R], [0.6, R - d]]) p.push([Math.cos(a + f * s) * r, Math.sin(a + f * s) * r]); }
  const n = o.spokes ?? 5, holes = [];
  if (n && !g.min) for (let i = 0; i < n; i++) { const a0 = i / n * TAU + 0.18, a1 = (i + 1) / n * TAU - 0.18; holes.push([...arc(0, 0, R * 0.72, a0, a1, 5), ...arc(0, 0, R * 0.3, a1 - 0.1, a0 + 0.1, 2)]); }
  g.ext(p, -th / 2, th / 2, { holes, crease: 0.3 });
  g.at(0, 0, 0, { rx: H }, () => { g.cyl(0, -th * 0.8, 0, R * 0.2, th * 1.6, { seg: 12 }); });
}
// Grating lying flat.
export function grate(g, x0, z0, x1, z1, y, o = {}) {
  const t = 0.04;
  g.box(x0, y - 0.08, z0, x1, y, z0 + t, { bev: 0 }); g.box(x0, y - 0.08, z1 - t, x1, y, z1, { bev: 0 }); g.box(x0, y - 0.08, z0, x0 + t, y, z1, { bev: 0 }); g.box(x1 - t, y - 0.08, z0, x1, y, z1, { bev: 0 });
  const gap = (o.gap || 0.08) * (g.lo ? 2.5 : 1), alongX = x1 - x0 > z1 - z0;
  if (alongX) for (let x = x0 + gap; x < x1 - 0.02; x += gap) g.box(x, y - 0.05, z0, x + 0.015, y, z1, { bev: 0, skip: 'fbd' });
  else for (let z = z0 + gap; z < z1 - 0.02; z += gap) g.box(x0, y - 0.05, z, x1, y, z + 0.015, { bev: 0, skip: 'lrd' });
}
export function cable(g, a, b, drop = 0.5, r = 0.012) { if (!g.min) g.tube(sag(a, b, drop, g.n(10, 4)), r, { seg: 4 }); }

// ---------------------------------------------------------------- lamps
// Caged bulkhead lamp on a wall.
export function bulkhead(g, x, y, c = 0xffc070, k = 4, s = 1) {
  g.at(x, y, 0, { rx: H, s }, () => {
    g.use('iron', () => { g.cyl(0, 0, 0, 0.1, 0.04, { seg: 10, sz: 1.4 }); if (g.hi) { for (const a of [-0.07, 0, 0.07]) g.tube(arc(0, 0.04, 0.09, 0, PI, 6, 0.12).map(([u, v]) => [u, v, a]), 0.007, { seg: 4 }); g.tube(arc(0, 0.04, 0.13, 0, PI, 6, 0.12).map(([u, v]) => [0, v, u]), 0.007, { seg: 4 }); } });
    g.use(glow(c, k), () => g.ball(0, 0.07, 0, 0.075, { sy: 1, sz: 1.5, seg: 10 }));
  });
  g.halo(x, y, 0.15 * s, 0.7 * s, c, 0.18);
}
// Enamel shade hanging from y.
export function pendant(g, x, y, z, drop = 0.6, o = {}) {
  const r = o.r || 0.22, c = o.c || 0xffc070, b = y - drop;
  g.use('matte#111111', () => g.rod([x, y, z], [x, b, z], 0.008));
  g.use(o.m || 'enamel#2c3a30', () => g.lathe([[r, 0], [r * 0.95, 0.03], [r * 0.5, r * 0.35], [r * 0.25, r * 0.55], [r * 0.15, r * 0.7], [0, r * 0.72]], x, b - r * 0.7, z, { seg: 16 }));
  g.use(glow(c, (o.k || 4) * 0.4), () => g.lathe([[0, r * 0.6], [r * 0.5, r * 0.33], [r * 0.97, 0.005]], x, b - r * 0.7, z, { seg: 16 }));
  g.use(glow(c, o.k || 5), () => g.ball(x, b - r * 0.62, z, r * 0.22, { seg: 8 }));
  g.halo(x, b - r * 0.8, z, r * 4, c, o.halo ?? 0.16);
  return [x, b - r - 0.05, z];
}
// Opal globe.
export function globe(g, x, y, z, r = 0.15, c = 0xffd090, k = 3) { g.use(glow(c, k), () => g.ball(x, y, z, r, { seg: 12 })); g.halo(x, y, z, r * 6, c, 0.16); }
// Cast-iron street lamp. Returns the light position.
export function streetLamp(g, x, y, z, o = {}) {
  const h = o.h || 4.2, c = o.c || 0xffc070, m = o.m || 'paint#1c2420';
  g.use(m, () => {
    g.lathe([[0.2, 0], [0.2, 0.12], [0.15, 0.2], [0.13, 0.7], [0.16, 0.75], [0.1, 0.9], [0.07, 1.1], [0.05, h - 0.5], [0.09, h - 0.45], [0.06, h - 0.35], [0.12, h - 0.25], [0, h - 0.25]], x, y, z, { seg: 12 });
    if (g.hi) { g.lathe([[0.125, 0.25], [0.115, 0.68]], x, y, z, { flute: 8, fd: 0.1 }); g.rod([x - 0.3, y + h - 0.9, z], [x + 0.3, y + h - 0.9, z], 0.015); }
    g.lathe([[0.24, 0.28], [0.2, 0.34], [0.08, 0.45], [0.03, 0.5], [0.04, 0.56], [0, 0.68]], x, y + h - 0.25, z, { seg: 8 });
    if (!g.min) for (let i = 0; i < 4; i++) { const a = i * H + 0.78; g.rod([x + Math.cos(a) * 0.11, y + h - 0.25, z + Math.sin(a) * 0.11], [x + Math.cos(a) * 0.22, y + h + 0.03, z + Math.sin(a) * 0.22], 0.012); }
  });
  g.use(glow(c, o.k || 5), () => g.lathe([[0.1, 0], [0.2, 0.28]], x, y + h - 0.25, z, { seg: 8, crease: 0.1 }));
  g.halo(x, y + h - 0.1, z, o.halo || 2.2, c, o.hk ?? 0.22);
  return [x, y + h - 0.4, z];
}

// ---------------------------------------------------------------- soft things
// Hanging cloth with folds, from y1 down to y0.
export function drape(g, x0, x1, y0, y1, z = 0.1, o = {}) {
  const w = x1 - x0, n = Math.max(2, Math.round(w / (o.fold || 0.14))), amp = o.amp || 0.05, seed = g.r() * 10;
  g.surf(g.min ? 1 : n * (g.hi ? 4 : 2), g.hi ? 6 : 2, (u, v) => {
    const pinch = o.tie ? 1 - 0.6 * Math.exp(-(((v - 0.35) / 0.15) ** 2)) : 1;
    const xx = o.tie ? (o.tie < 0 ? x0 + u * w * pinch : x1 - (1 - u) * w * pinch) : x0 + u * w;
    return [xx, lerp(y0, y1, v) + (v < 0.01 ? 0.02 * Math.sin(u * 20) : 0), z + amp * Math.sin(u * n * TAU + noise(u * 3, v * 2, seed)) * (1.2 - v * 0.5)];
  }, { out: [0, 0, 1], both: o.both, occ: (i, j) => 0.25 * (0.5 - 0.5 * Math.sin(j / (g.hi ? 4 : 2) * TAU)) });
}
// A sheet hung from a line between a and b.
export function washing(g, a, b, drop, o = {}) {
  const d = norm(sub(b, a)), nrm = [-d[2], 0, d[0]], s = g.r() * 9;
  g.surf(g.n(6, 2), g.n(4, 1), (u, v) => { const p = mix(a, b, u), k = Math.sin(u * 9 + s) * 0.04 * v + (o.blow || 0.08) * v * v; return [p[0] + nrm[0] * k, p[1] - v * drop * (o.shape ? o.shape(u) : 1), p[2] + nrm[2] * k]; }, { both: true, out: nrm });
}

// ---------------------------------------------------------------- odds
export function crate(g, x, y, z, w, h, d, yaw = 0, m = 'timber#6a5238') {
  g.at(x, y, z, yaw, () => g.use(m, () => {
    g.cb(0, 0, 0, w - 0.03, h - 0.03, d - 0.03, { bev: 0 });
    if (g.min) return;
    const t = 0.07;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cb(sx * (w / 2 - t / 2), 0, sz * (d / 2 - t / 2), t, h, t, { bev: 0 });
    for (const yy of [0, h - t]) { for (const s of [-1, 1]) { g.cb(0, yy, s * (d / 2 - 0.02), w, t, 0.045, { bev: 0 }); g.cb(s * (w / 2 - 0.02), yy, 0, 0.045, t, d, { bev: 0 }); } }
    for (const s of [-1, 1]) g.beam([-w / 2 + t, t, s * (d / 2 - 0.015)], [w / 2 - t, h - t, s * (d / 2 - 0.015)], 0.03, t, { bev: 0, up: [0, 0, 1] });
  }));
}
export function barrel(g, x, y, z, r = 0.3, h = 0.9, m = 'paint#3a4a40') {
  g.use(m, () => g.lathe([[r * 0.97, 0], [r, 0.02], [r, h * 0.32], [r * 1.04, h * 0.34], [r, h * 0.36], [r, h * 0.64], [r * 1.04, h * 0.66], [r, h * 0.68], [r, h], [r * 0.95, h], [r * 0.95, h - 0.02], [0, h - 0.02]], x, y, z, { seg: 14 }));
}
// Scattered rubble.
export function rubble(g, x, y, z, R, n, m = 'brick', s = 0.15) {
  if (g.min) return;
  g.use(m, () => g.with({ jit: 0.25 }, () => { for (let i = 0; i < n * (g.lo ? 0.4 : 1); i++) { const a = g.r() * TAU, d = R * Math.sqrt(g.r()), k = s * g.r.range(0.5, 1.3); g.at(x + Math.cos(a) * d, y + k * 0.2 + (1 - d / R) * s, z + Math.sin(a) * d, { ry: g.r() * 6, rx: g.r() - 0.5, rz: g.r() - 0.5 }, () => g.cc(0, 0, 0, k * 1.8, k * 0.6, k, { bev: 0 })); } }));
}
// Turned baluster.
export const baluster = (g, x, y, z, h = 0.7, r = 0.08) => g.lathe([[r, 0], [r, h * 0.08], [r * 0.6, h * 0.14], [r, h * 0.35], [r * 0.9, h * 0.5], [r * 0.45, h * 0.75], [r * 0.6, h * 0.85], [r, h * 0.92], [r, h]], x, y, z, { seg: 8 });
export function urn(g, x, y, z, s = 1) {
  g.at(x, y, z, { s }, () => {
    g.cb(0, 0, 0, 0.4, 0.1, 0.4);
    g.lathe([[0.16, 0.1], [0.08, 0.2], [0.1, 0.28], [0.26, 0.42], [0.3, 0.6], [0.24, 0.72], [0.28, 0.78], [0.2, 0.82], [0.1, 0.95], [0.05, 1.0], [0.07, 1.06], [0, 1.15]], 0, 0, 0, { seg: 14 });
  });
}
export { col, glow, circle, rrect, archway, spline, inset, add };
