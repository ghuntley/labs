// Things built and left lying about outdoors: camp works, war gear, wreckage and the hard growth of Roshar.
import * as THREE from './three.js';
import { template, rng, col, tint, mixc, lerp, clamp, ss, vn, gn, curve, sag, hash1 } from './out-kit.js';
import { boulder } from './out-land.js';

const TAU = Math.PI * 2;
export const WOOD = ['#9a8068', '#8a7058', '#a08870', '#7a6450'], CHAR = ['#3a302a', '#2e2824', '#463a30'], SACK = ['#8a7a60', '#7a6a52', '#968668', '#6e604c'];
const G = (nu, nv, f) => Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => f(i / nu, j / nv, i, j)));

// ------------------------------------------------------------------ cloth
/** A hanging banner from a crossbar at y, `w` wide and `h` long, facing +z. */
export function banner(g, x, y, z, w, h, c, { trim = '#9a8458', key = 'flag', ph = 0, tail = 0.25, mark = true, nu = 4, nv = 8 } = {}) {
  const C = col(c), T = col(trim);
  const P = G(nu, nv, (u, v) => { const s = u * 2 - 1, cut = v > 0.99 ? tail * h * (1 - Math.abs(s)) * 0.6 : 0; return [x + s * w / 2, y - v * h + cut, z + Math.sin(u * 9 + ph * 7) * 0.03 * w * v]; });
  g.grid(key, P, C, { uv: (i, j) => [(j / nv) ** 1.2, ph], c: (i, j) => (j === nv - 1 || (j === 1 && nv > 5) ? T : C), ao: (i, j) => 0.8 + 0.2 * (j / nv) });
  if (mark) { // a glyph-like lozenge on both faces
    const cy = y - h * 0.42, r = w * 0.24, b = g.buf(key), fr = (0.42) ** 1.2;
    for (const s of [1, -1]) { const o = b.n; for (const [dx, dy] of [[0, -1.5], [1, 0], [0, 1.5], [-1, 0]]) g.v(b, x + dx * r, cy + dy * r, z + s * 0.05, 0, 0, s, T, 1, fr, ph); s > 0 ? b.idx.push(o, o + 1, o + 2, o, o + 2, o + 3) : b.idx.push(o, o + 2, o + 1, o, o + 3, o + 2); }
  }
}
/** A pennant streaming from a mast top toward +x. */
export function pennant(g, x, y, z, len, h, c, ph = 0, key = 'flag') {
  const P = G(6, 1, (u, v) => [x + u * len, y - h * (0.5 + (v - 0.5) * (1 - u * 0.9)) - u * u * len * 0.15, z + Math.sin(u * 5 + ph * 6) * 0.1 * u]);
  g.grid(key, P, c, { uv: (i, j) => [i / 6, ph] });
}
/** Standard on a pole. */
export function standard(g, c, { h = 5, w = 1.1, len = 2.2, ph = 0, key = 'flag', lean = 0 } = {}) {
  g.in(0, 0, 0, 0, g => {
    g.cyl('wood', 0.06, 0.04, h, 0, -0.3, 0, '#8a7058', 6); g.rod('wood', [-w / 2 - 0.1, h - 0.5, 0.06], [w / 2 + 0.1, h - 0.5, 0.06], 0.03, '#8a7058', 4);
    g.lathe('gold', [[0.03, 0], [0.08, 0.1], [0.02, 0.4], [0, 0.45]], 0, h - 0.32, 0, '#c8b080', 6);
    banner(g, 0, h - 0.52, 0.08, w, len, c, { ph, key });
  }, 1, 0, lean);
}
/** Sagging awning between four corners. */
export function awning(g, a, b, c, d, color, { drop = 0.15, n = 5, key = 'canvas', stripe, ph = 0 } = {}) {
  const P = G(n, n, (u, v) => { const p = [0, 1, 2].map(k => lerp(lerp(a[k], b[k], u), lerp(d[k], c[k], u), v)); p[1] -= drop * Math.sin(u * Math.PI) * (0.4 + 0.6 * Math.sin(v * Math.PI)); return p; });
  const C = col(color), S = stripe && col(stripe);
  g.grid(key, P, C, { uv: (i, j) => [Math.sin((i / n) * Math.PI) * Math.sin((j / n) * Math.PI) * 0.8 + 0.1, ph], c: S ? i => (i % 2 ? S : C) : null });
}
export function rope(g, a, b, drop = 0.2, r = 0.015) { g.tube('plain', sag(a, b, drop, 6), r, '#6a5a44', 3); }

// ------------------------------------------------------------------ camp works
/** Soulcast barrack: a seamless loaf of grown stone, door at +z. */
export function barrack(g, R, { w = 6.4, l = 13, h = 3.7, c = '#b8aa96', flag, lod = 0, lit = 0.5 } = {}) {
  const seg = lod > 1 ? 5 : lod ? 7 : 12, rows = lod > 1 ? 3 : lod ? 5 : 10, C = col(c), seed = R() * 50;
  const sec = (t, e = 1) => { const a = t * Math.PI, ca = Math.cos(a), sa = Math.max(0, Math.sin(a)); return [Math.sign(ca) * Math.abs(ca) ** 0.75 * w / 2 * e, sa ** 0.62 * h * e]; };
  const P = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, z = lerp(-l / 2, l / 2, t), back = ss(0, 0.22, t), e = lerp(0.55, 1, Math.sqrt(back)) * (t > 0.97 ? 0.97 : 1), row = [];
    for (let i = 0; i <= seg; i++) { const [x, y] = sec(i / seg, e); const k = 1 + gn(z * 0.4 + seed, i * 0.5) * 0.025; row.push([x * k * (1 + (1 - ss(0, 0.8, y)) * 0.06), y * lerp(0.5, 1, back) * k - 0.25, z]); }
    P.push(row);
  }
  g.grid('crem', P, C, { ao: (i, j, p) => 0.55 + 0.45 * ss(-0.2, 1.6, p[1]), c: (i, j, p) => tint(C, 0.9 + 0.15 * vn(p[2] * 0.5 + seed, p[1])) });
  // end walls
  for (const [j, s] of [[rows, 1], [0, -1]]) { const row = P[j], z = row[0][2], mid = [0, -0.25, z]; for (let i = 0; i < seg; i++) s > 0 ? g.tri('crem', mid, row[i], row[i + 1], tint(C, 0.92), 0.85) : g.tri('crem', mid, row[i + 1], row[i], tint(C, 0.85), 0.7); }
  const fz = l / 2, D = tint(C, 0.82);
  if (lod > 1) { g.quad('plain', [-0.7, 0, fz + 0.03], [0.7, 0, fz + 0.03], [0.7, 2.1, fz + 0.03], [-0.7, 2.1, fz + 0.03], '#2a2018'); g.box('crem', 0.7, 1.6, 0.7, 0.8, h - 0.6, -l * 0.15, D, { bev: 0, skip: 'b' }); return; }
  // moulded ribs
  if (!lod) for (let k = 1; k < 5; k++) { const z = lerp(-l / 2 + 3, l / 2 - 0.6, k / 5); const rib = []; for (const [dz, e] of [[-0.22, 0.99], [-0.12, 1.035], [0.12, 1.035], [0.22, 0.99]]) rib.push(Array.from({ length: seg + 1 }, (_, i) => { const [x, y] = sec(i / seg, e); return [x, y - 0.25, z + dz]; })); g.grid('crem', rib, D, { ao: (i, j, p) => 0.6 + 0.4 * ss(0, 1.5, p[1]) }); }
  // doorway with a heavy grown surround
  g.box('plain', 1.4, 2.2, 0.1, 0, -0.1, fz, '#15100c', { bev: 0 });
  g.box('planks', 0.62, 2.1, 0.08, -0.36, -0.05, fz + 0.06, '#7a6048', { bev: 0 });
  if (R() < lit) g.quad('pane', [0, 0, fz + 0.07], [0.62, 0, fz + 0.07], [0.62, 2.0, fz + 0.07], [0, 2.0, fz + 0.07], '#c87838');
  else g.box('planks', 0.62, 2.1, 0.08, 0.36, -0.05, fz + 0.06, '#7a6048', { bev: 0 });
  fixPane(g);
  const arch = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; arch.push([Math.cos(a) * 0.95, 1.75 + Math.sin(a) * 0.7, fz + 0.05]); }
  g.tube('crem', [[0.95, -0.2, fz + 0.05], ...arch, [-0.95, -0.2, fz + 0.05]], 0.24, D, lod ? 4 : 6);
  g.box('crem', 2.6, 0.3, 0.9, 0, -0.2, fz + 0.4, D, { bev: lod ? 0 : 0.05 });
  // chimney and slit windows
  g.lathe('crem', [[0.55, 0], [0.4, 0.5], [0.36, 1.3], [0.45, 1.4], [0.45, 1.55], [0.25, 1.55], [0.25, 1.3]], 0.8, h - 0.6, -l * 0.15, D, lod ? 6 : 10);
  if (!lod) {
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      const z = lerp(-l / 2 + 4.2, l / 2 - 1.8, k / 2), x = s * (w / 2 - 0.12);
      g.in(x, 1.5, z, s * Math.PI / 2, g => { g.box('crem', 1.0, 0.7, 0.4, 0, -0.1, 0, D, { bev: 0.06 }); pane(g, 0, 0.05, 0.21, 0.7, 0.4, R() < lit ? '#d08840' : null); });
    }
    if (flag) { g.in(1.9, 0, fz + 0.1, 0, g => { g.rod('wood', [-0.5, 2.6, 0.15], [0.5, 2.6, 0.15], 0.03, '#806850', 4); banner(g, 0, 2.58, 0.2, 0.8, 1.5, flag, { ph: R(), nu: 2, nv: 6 }); }); }
    // lantern by the door
    g.rod('iron', [-1.5, 2.3, fz], [-1.5, 2.3, fz + 0.4], 0.02, '#ffffff', 4); lampGlass(g, -1.5, 2.1, fz + 0.4, '#ffb060');
  }
}
function fixPane(g) { const m = g.mats.pane; if (!m) return; const b = g.B.b.get(m); if (b && b.n >= 4) for (let i = b.n - 4; i < b.n; i++) { b.uv[i * 2] = 0; b.uv[i * 2 + 1] = i - b.n + 4 < 2 ? 0.8 : 0.3; } }
/** A pane facing +z, its foot at y. No colour leaves it dark. */
export function pane(g, x, y, z, w, h, c, always = 0) {
  if (!c) { g.quad('plain', [x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], '#16130f', 0.6); return; }
  const b = g.buf('pane'), C = col(c), o = b.n;
  g.v(b, x - w / 2, y, z, 0, 0, 1, C, 1, always, 0.9); g.v(b, x + w / 2, y, z, 0, 0, 1, C, 1, always, 0.9); g.v(b, x + w / 2, y + h, z, 0, 0, 1, C, 1, always, 0.25); g.v(b, x - w / 2, y + h, z, 0, 0, 1, C, 1, always, 0.25);
  b.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
}
/** A small caged light. */
export function lampGlass(g, x, y, z, c = '#ffb060', s = 1, always = 0) {
  g.lathe('pane', [[0, -0.13 * s], [0.09 * s, -0.08 * s], [0.1 * s, 0.06 * s], [0, 0.13 * s]], x, y, z, c, 6);
  const b = g.buf('pane'); for (let i = b.n - 28; i < b.n; i++) { b.uv[i * 2] = always; b.uv[i * 2 + 1] = 1; }
  g.lathe('iron', [[0.12 * s, 0.08 * s], [0.02 * s, 0.2 * s]], x, y, z, '#ffffff', 6);
}
/** Sphere lamp or lantern on a post. */
export function lampPost(g, c = '#ffb060', h = 3, always = 0) {
  g.cyl('wood', 0.08, 0.06, h, 0, -0.2, 0, '#7a6450', 6); g.rod('iron', [0, h - 0.4, 0], [0.5, h - 0.3, 0], 0.025, '#ffffff', 4); lampGlass(g, 0.48, h - 0.55, 0, c, 1.3, always);
}

/** Ridge tent with sagging canvas, open flaps and guy ropes. Door at +z. */
export function tent(g, R, { w = 3.6, l = 4.4, h = 2.5, c = '#a89878', wall = 0.5, lod = 0, trim } = {}) {
  const C = col(c), nu = lod ? 4 : 10, nv = lod ? 2 : 6, ph = R();
  const prof = (u, v) => { const s = u * 2 - 1, a = Math.abs(s), droop = Math.sin(v * Math.PI) * 0.14; const y = wall + (h - wall) * (1 - a) ** 1.35 - droop * (1 - a * 0.6) - Math.sin(a * Math.PI) * 0.08; return [s * w / 2 * (1 - 0.04 * Math.sin(v * Math.PI)), y, (v - 0.5) * l]; };
  const P = G(nu, nv, prof);
  g.grid('canvas', P, C, { uv: (i, j) => [Math.sin((j / nv) * Math.PI) * 0.25 * Math.sin(((i / nu) * 2 % 1) * Math.PI), ph], c: (i, j) => tint(trim && Math.abs(i / nu - 0.5) < 0.12 ? trim : C, 0.85 + 0.15 * vn(i * 0.8 + ph * 9, j)), ao: () => 0.95 });
  for (const s of [-1, 1]) g.grid('canvas', G(nv, 1, (u, v) => [s * w / 2 * (1 - 0.04 * Math.sin(u * Math.PI)) + s * 0.05 * (1 - v), v * wall - 0.05, (u - 0.5) * l]), tint(C, 0.75), { uv: () => [0, ph], ao: (i, j) => 0.6 + j * 0.3 });
  const end = (z, open) => {
    for (let i = 0; i < nu; i++) {
      const p = prof(i / nu, z > 0 ? 1 : 0), q = prof((i + 1) / nu, z > 0 ? 1 : 0), mid = Math.abs((p[0] + q[0]) / 2) < w * 0.17;
      if (open && mid) continue;
      const b = g.buf('canvas'), o = b.n, K = tint(C, 0.8);
      for (const [x, y, ao] of [[p[0], -0.05, 0.6], [q[0], -0.05, 0.6], [q[0], q[1], 0.9], [p[0], p[1], 0.9]]) g.v(b, x, y, z, 0, 0, z > 0 ? 1 : -1, K, ao, 0, ph);
      b.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  };
  end(-l / 2 + 0.03, false); end(l / 2 - 0.03, true);
  g.quad('plain', [-w * 0.22, 0, l / 2 - 0.6], [w * 0.22, 0, l / 2 - 0.6], [w * 0.22, wall + (h - wall) * 0.4, l / 2 - 0.6], [-w * 0.22, wall + (h - wall) * 0.4, l / 2 - 0.6], '#120e0a', 0.3); g.tri('plain', [-w * 0.22, wall + (h - wall) * 0.4, l / 2 - 0.6], [w * 0.22, wall + (h - wall) * 0.4, l / 2 - 0.6], [0, h * 0.85, l / 2 - 0.6], '#120e0a', 0.3);
  if (lod) return;
  for (const s of [-1, 1]) { g.cyl('wood', 0.05, 0.04, h + 0.25, 0, 0, s * l / 2, '#806850', 5); rope(g, [0, h, s * l / 2], [0, 0, s * (l / 2 + 1.3)], 0.03); }
  for (const s of [-1, 1]) for (const t of [-0.45, 0, 0.45]) { rope(g, [s * w / 2, wall, t * l], [s * (w / 2 + 0.7), 0, t * l * 1.1], 0.02); g.box('wood', 0.05, 0.25, 0.05, s * (w / 2 + 0.7), -0.05, t * l * 1.1, '#806850', { bev: 0 }); }
  // rolled flaps
  for (const s of [-1, 1]) g.rod('canvas', [s * 0.15, h - 0.35, l / 2 + 0.02], [s * w * 0.24, 0.9, l / 2 + 0.05], 0.08, tint(C, 0.9), 5);
}

/** Round command pavilion with scalloped valance and pennant. */
export function pavilion(g, R, { r = 3.2, h = 5, c = '#2c4c9a', c2 = '#a89c84', lod = 0 } = {}) {
  const n = lod ? 12 : 24, C = col(c), C2 = col(c2), ph = R(), wall = 2.3;
  const ring = (rr, y, k = 0) => Array.from({ length: n }, (_, i) => { const a = (-i / n) * TAU, q = rr * (1 - (i % 2 ? 0.04 : 0) - k); return [Math.cos(a) * q, y, Math.sin(a) * q]; });
  const stripe = i => ((i >> (lod ? 0 : 1)) % 2 ? C : C2);
  const flat = (P, cc, fr) => { // each gore keeps one colour
    const b = g.buf('canvas');
    for (let i = 0; i < n; i++) { const K = cc(i), o = b.n; for (let j = 0; j < P.length; j++) for (const q of [i, (i + 1) % n]) { const p = P[j][q], l = Math.hypot(p[0], p[2]) || 1, up = j && P[j][0][1] > wall ? 0.8 : 0; g.v(b, p[0], p[1], p[2], p[0] / l, up, p[2] / l, K, p[1] < 0.1 ? 0.6 : 1, fr * (j / (P.length - 1)), ph); }
      for (let j = 0; j < P.length - 1; j++) { const a = o + j * 2; b.idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
  };
  flat([ring(r, -0.05), ring(r * 0.99, wall)], i => tint(stripe(i), 0.85), 0);
  flat([ring(r * 1.08, wall - 0.05), ring(r * 0.72, wall + (h - wall) * 0.25), ring(r * 0.4, wall + (h - wall) * 0.55), ring(r * 0.12, h - 0.3), ring(0.02, h)], stripe, 0.1);
  if (!lod) {
    const b = g.buf('canvas'), A = ring(r * 1.08, wall - 0.05);
    for (let i = 0; i < n; i++) { const p = A[i], q = A[(i + 1) % n], o = b.n, K = i % 2 ? C : col('#b89a58'), l = Math.hypot(p[0], p[2]);
      g.v(b, p[0], p[1], p[2], p[0] / l, 0, p[2] / l, K, 1, 0, ph); g.v(b, q[0], q[1], q[2], q[0] / l, 0, q[2] / l, K, 1, 0, ph); g.v(b, (p[0] + q[0]) / 2, p[1] - 0.45, (p[2] + q[2]) / 2, p[0] / l, 0, p[2] / l, K, 1, 0.8, ph); b.idx.push(o, o + 2, o + 1); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.4; rope(g, [Math.cos(a) * r, wall, Math.sin(a) * r], [Math.cos(a) * (r + 1.1), 0, Math.sin(a) * (r + 1.1)], 0.03); }
  }
  g.quad('plain', [-0.6, 0, r + 0.02], [0.6, 0, r + 0.02], [0.5, 2, r + 0.02], [-0.5, 2, r + 0.02], '#15100c', 0.4);
  g.cyl('wood', 0.05, 0.03, 1.6, 0, h - 0.3, 0, '#806850', 5); pennant(g, 0, h + 1.25, 0, 1.6, 0.5, C, ph);
}

/** Timber watchtower with a brazier platform. Returns the height of its deck. */
export function watchtower(g, R, { h = 9, w = 3.2, c = '#2c4c9a', lod = 0 } = {}) {
  const W1 = '#8a7058', W2 = '#7a624c', b = w / 2 + 0.6, t = w / 2;
  const leg = (sx, sz, y) => [sx * lerp(b, t, y / h), y, sz * lerp(b, t, y / h)];
  const cs = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (const [sx, sz] of cs) g.beam('wood', leg(sx, sz, -0.5), leg(sx, sz, h + 2.6), 0.26, 0.26, W1);
  const lv = Math.round(h / 3);
  for (let k = 0; k < lv; k++) for (let i = 0; i < 4; i++) {
    const [ax, az] = cs[i], [bx, bz] = cs[(i + 1) % 4], y0 = (k / lv) * h, y1 = ((k + 1) / lv) * h;
    g.beam('wood', leg(ax, az, y1), leg(bx, bz, y1), 0.16, 0.18, W2);
    if (!lod || k % 2 === 0) { g.beam('wood', leg(ax, az, y0), leg(bx, bz, y1), 0.1, 0.12, W2); if (!lod) g.beam('wood', leg(bx, bz, y0), leg(ax, az, y1), 0.1, 0.12, W2); }
  }
  g.box('planks', w + 1.2, 0.2, w + 1.2, 0, h, 0, '#a08870', { bev: 0 });
  for (let i = 0; i < 4; i++) g.in(0, h + 0.2, 0, (i * Math.PI) / 2, g => { g.box('planks', w + 1.2, 1.0, 0.1, 0, 0, t + 0.55, '#907860', { bev: 0 }); if (!lod) banner(g, 0, 0.95, t + 0.64, 1.2, 2.0, c, { ph: R(), nu: 2, nv: 6 }); });
  // pitched roof
  const e = t + 1.0, y = h + 2.5, apex = [0, y + 1.8, 0];
  for (let i = 0; i < 4; i++) { const [ax, az] = cs[i], [bx, bz] = cs[(i + 1) % 4]; g.tri('roof', [bx * e, y, bz * e], [ax * e, y, az * e], apex, '#a89888'); g.tri('planks', [ax * e, y, az * e], [bx * e, y, bz * e], apex, '#605040', 0.5); }
  g.cyl('wood', 0.05, 0.03, 2.2, 0, y + 1.6, 0, W1, 5); pennant(g, 0, y + 3.7, 0, 2.4, 0.7, c, R());
  if (!lod) { for (const s of [-0.3, 0.3]) g.beam('wood', [s, 0, b + 0.8], [s, h, t + 0.6], 0.07, 0.07, W2); for (let k = 0.4; k < h; k += 0.45) { const z = lerp(b + 0.8, t + 0.6, k / h); g.box('wood', 0.6, 0.05, 0.05, 0, k, z, W2, { bev: 0 }); } }
  return h + 0.2;
}

/** Stout grown-stone keep of a highprince. */
export function keep(g, R, { r = 9, h = 16, c = '#b0a490', flag = '#2c4c9a' } = {}) {
  const C = col(c), D = tint(C, 0.85);
  g.lathe('crem', [[r * 1.25, -2], [r * 1.08, 2], [r, 5], [r * 0.95, h], [r * 1.05, h + 0.6], [r * 1.05, h + 1.8], [r * 0.9, h + 1.8], [r * 0.9, h + 1]], 0, 0, 0, C, 28, { ao: i => (i < 2 ? 0.7 : 1) });
  g.lathe('crem', [[r * 0.9, h + 1], [r * 0.6, h + 1]], 0, 0, 0, D, 28);
  g.lathe('crem', [[r * 0.55, h], [r * 0.5, h + 9], [r * 0.58, h + 9.5], [r * 0.58, h + 10.5], [r * 0.5, h + 10.5]], 0, 0, 0, C, 20);
  g.lathe('roof', [[r * 0.52, h + 10.4], [r * 0.45, h + 12.5], [r * 0.25, h + 14.5], [0, h + 15.5]], 0, 0, 0, mixc(flag, '#807870', 0.5), 20, { smooth: true });
  g.cyl('gold', 0.15, 0.05, 5, 0, h + 15, 0, '#c8b080', 6); pennant(g, 0, h + 19.8, 0, 6, 1.8, flag, R());
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.in(0, 0, 0, a, g => {
    g.box('crem', 1.3, h * 0.8, 1.6, 0, -1, r * 0.98, D, { bev: 0 }); g.box('crem', 1.6, 1.2, 0.8, 0, h + 1.8, r, C, { bev: 0 });
    g.in(0, 0, 0, TAU / 24, g => { for (const y of [6, 10.5]) pane(g, 0, y, r * 0.985 - (y - 5) * 0.04, 0.9, 2.2, R() < 0.6 ? '#e09850' : null); if (i % 3 === 0) banner(g, 0, h - 0.5, r * 1.07, 2.4, 6, flag, { ph: R() }); });
    if (i % 2) pane(g, 0, h + 4, r * 0.535, 0.8, 2.4, '#e09850');
  }); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78; g.in(Math.cos(a) * r * 1.05, 0, Math.sin(a) * r * 1.05, 0, g => { g.lathe('crem', [[3.2, -2], [2.6, 3], [2.4, h + 4], [2.9, h + 4.5], [2.9, h + 5.5], [2.4, h + 5.5]], 0, 0, 0, D, 14); g.lathe('roof', [[2.6, h + 5.4], [1.6, h + 8], [0, h + 11]], 0, 0, 0, mixc(flag, '#807870', 0.5), 14); }); }
}

/** Low wall of fitted stones along x, centred. */
export function drystone(g, R, len, h = 1, d = 0.7, c = '#b0a898', lod = 0) {
  const C = col(c);
  g.box('stone', len, h + 0.3, d * 0.85, 0, -0.3, 0, tint(C, 0.8), { bev: 0, ao: 0.8 });
  const n = Math.round(len / (lod ? 1.6 : 0.7));
  for (let i = 0; i < n; i++) { const x = -len / 2 + ((i + 0.5) / n) * len; g.box('stone', (len / n) * 0.96, 0.22, d + 0.1, x, h - 0.04 + R.range(-0.03, 0.03), 0, tint(C, R.range(0.85, 1.1)), { ry: R.range(-0.05, 0.05), bev: lod ? 0 : 0.04 }); }
  if (!lod) for (let i = 0; i < len * 1.5; i++) { const s = R() < 0.5 ? 1 : -1; g.box('stone', R.range(0.4, 0.8), R.range(0.22, 0.32), 0.2, R.range(-len / 2 + 0.4, len / 2 - 0.4), R.range(0, h - 0.35), s * d * 0.4, tint(C, R.range(0.75, 1.05)), { bev: 0 }); }
}

/** A run of sharpened stakes along x. */
export function stakes(g, R, len, h = 2.6, burnt = false) {
  const n = Math.round(len / 0.32);
  for (let i = 0; i < n; i++) { const x = -len / 2 + (i + 0.5) * (len / n), hh = h * R.range(0.85, burnt ? 1.0 : 1.1) * (burnt && R() < 0.3 ? 0.4 : 1), c = tint(burnt ? R.pick(CHAR) : '#a08a70', R.range(0.75, 1.1));
    g.in(x, -0.2, R.range(-0.04, 0.04), 0, g => g.lathe('bark', [[0.16, 0], [0.15, hh], [0.01, hh + 0.45]], 0, 0, 0, c, 6), 1, R.range(-0.05, 0.05), R.range(-0.05, 0.05)); }
  for (const y of [0.6, h * 0.65]) if (!burnt || y < 1) g.box('wood', len, 0.14, 0.12, 0, y, 0.2, burnt ? CHAR[0] : WOOD[1], { bev: 0 });
}
/** Crossed stakes lashed to a beam: a field barricade. */
export function cheval(g, R, len = 3.5, burnt = false) {
  const C = () => (burnt ? R.pick(CHAR) : R.pick(WOOD));
  g.rod('bark', [-len / 2, 0.75, 0], [len / 2, 0.75, 0], 0.13, burnt ? CHAR[1] : '#a08a70', 6);
  for (let x = -len / 2 + 0.3; x < len / 2; x += 0.6) { const s = Math.round(x / 0.6) % 2 ? 1 : -1; g.tube('wood', [[x, -0.1, -s * 0.8], [x + 0.05, 0.75, 0], [x + 0.1, 1.6 * R.range(0.8, 1.1), s * 0.8]], [0.07, 0.07, 0.005], C(), 5); }
}

// ------------------------------------------------------------------ stores
export const sackT = k => template('sack' + k, g => { g.ball('plain', 0.3, 0, 0.16, 0, '#ffffff', [1.5, 0.62, 1], 8); g.ball('plain', 0.08, 0.46, 0.18, 0, '#c0b0a0', [1, 0.8, 1], 5); });
export function sacks(g, R, n = 6) {
  let k = 0; for (let row = 0; k < n; row++) { const m = Math.max(1, 3 - row); for (let i = 0; i < m && k < n; i++, k++) g.in((i - (m - 1) / 2) * 0.62 + R.range(-0.05, 0.05), row * 0.27, R.range(-0.08, 0.08), Math.PI / 2 + R.range(-0.25, 0.25), g => g.stamp(sackT(k % 2), R.pick(SACK), 0.7 + row * 0.15)); }
}
export function crate(g, R, x, y, z, s = 0.8, ry = 0) {
  const c = R.pick(WOOD);
  g.in(x, y, z, ry, g => { g.box('planks', s, s * 0.85, s, 0, 0, 0, c, { bev: 0.02 }); for (const q of [-1, 1]) for (const r of [-1, 1]) g.box('wood', 0.08, s * 0.85 + 0.01, 0.08, q * (s / 2 - 0.03), 0, r * (s / 2 - 0.03), tint(c, 0.8), { bev: 0 }); });
}
export function keg(g, x, y, z, s = 1, c = '#9a7a5c') {
  g.lathe('wood', [[0.28 * s, 0], [0.36 * s, 0.45 * s], [0.28 * s, 0.9 * s], [0, 0.88 * s]], x, y, z, c, 10, { ao: i => (i ? 1 : 0.6) });
  for (const t of [0.18, 0.72]) g.lathe('iron', [[0.325 * s, (t - 0.03) * s], [0.335 * s, (t + 0.03) * s]], x, y, z, '#ffffff', 10);
}
export function stores(g, R, n = 5) {
  crate(g, R, 0, 0, 0, 0.9, R() * 0.5); crate(g, R, 0.95, 0, 0.1, 0.75, R()); if (n > 3) crate(g, R, 0.3, 0.76, 0, 0.65, R());
  keg(g, -0.9, 0, 0.2); keg(g, -0.75, 0, -0.55, 0.9); if (n > 4) g.in(0.2, 0, 1.1, 0.2, g => sacks(g, R, 4));
}
export function jar(g, x, y, z, s, c) { g.lathe('plain', [[0.12 * s, 0], [0.24 * s, 0.25 * s], [0.2 * s, 0.45 * s], [0.1 * s, 0.55 * s], [0.13 * s, 0.62 * s], [0.08 * s, 0.6 * s]], x, y, z, c, 9, { smooth: true, ao: i => (i ? (i > 4 ? 0.4 : 1) : 0.6) }); }

/** Rack of spears and shields. */
export function rack(g, R, c = '#2c4c9a') {
  for (const s of [-1, 1]) { g.beam('wood', [s * 1.1, 0, -0.35], [s * 1.1, 1.5, 0], 0.08, 0.08, WOOD[1]); g.beam('wood', [s * 1.1, 0, 0.35], [s * 1.1, 1.5, 0], 0.08, 0.08, WOOD[1]); }
  g.box('wood', 2.5, 0.08, 0.1, 0, 1.35, 0, WOOD[0], { bev: 0 }); g.box('wood', 2.3, 0.08, 0.3, 0, 0.1, 0.25, WOOD[0], { bev: 0 });
  for (let i = 0; i < 7; i++) { const x = -0.9 + i * 0.3 + R.range(-0.04, 0.04); spear(g, [x, 0.1, 0.3], [x + R.range(-0.1, 0.1), 2.5, -0.15]); }
  for (let i = 0; i < 2; i++) shield(g, -0.6 + i * 1.1, 0.42, 0.55, 0.4, i ? c : '#6a5a48', -0.35, R.range(-0.3, 0.3));
}
export function spear(g, a, b, c = '#8a7058') {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), m = a.map((v, i) => v + d[i] * (1 - 0.28 / l)), k = a.map((v, i) => v + d[i] * (1 - 0.2 / l));
  g.rod('wood', a, m, 0.022, c, 4); g.tube('metal', [m, k, b], [0.02, 0.05, 0.002], '#a0a0a0', 4, { sq: 0.3 });
}
export function shield(g, x, y, z, r, c, rx = 0, ry = 0) {
  g.in(x, y, z, ry, g => g.in(0, 0, 0, 0, g => {
    g.lathe('wood', [[r, -0.02], [r, 0.02], [r * 0.6, 0.06], [0, 0.08]], 0, 0, 0, c, 12, { smooth: false });
    g.lathe('wood', [[0, -0.02], [r, -0.02]], 0, 0, 0, '#6a5440', 12);
    g.lathe('iron', [[r * 1.02, -0.03], [r * 1.03, 0.03], [r * 0.9, 0.045]], 0, 0, 0, '#ffffff', 12);
    g.lathe('metal', [[r * 0.25, 0.07], [r * 0.15, 0.13], [0, 0.15]], 0, 0, 0, '#a0a0a0', 8);
  }, 1, Math.PI / 2), 1, rx);
}
export function sword(g, a, b) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); d.normalize();
  const at = t => [a[0] + d.x * t, a[1] + d.y * t, a[2] + d.z * t];
  g.beam('metal', at(0), at(L - 0.25), 0.06, 0.015, '#b0b0b0'); g.beam('iron', at(L - 0.26), at(L - 0.22), 0.24, 0.04, '#ffffff'); g.rod('plain', at(L - 0.22), at(L), 0.02, '#3a2a20', 4);
}
export function bench(g, len = 1.8) { g.box('wood', len, 0.07, 0.35, 0, 0.42, 0, WOOD[0], { bev: 0.01 }); for (const s of [-1, 1]) g.box('wood', 0.08, 0.42, 0.3, s * (len / 2 - 0.2), 0, 0, WOOD[1], { bev: 0 }); }
export function table(g, w = 2, d = 0.9, h = 0.8) { g.box('planks', w, 0.06, d, 0, h - 0.06, 0, WOOD[2], { bev: 0.01 }); for (const s of [-1, 1]) for (const q of [-1, 1]) g.box('wood', 0.08, h - 0.06, 0.08, s * (w / 2 - 0.15), 0, q * (d / 2 - 0.12), WOOD[1], { bev: 0 }); }

/** Fire pit ringed with stones, logs laid across. */
export function firepit(g, R, r = 0.7) {
  const n = Math.round(r * 14);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.in(Math.cos(a) * r, 0, Math.sin(a) * r, a, g => g.stamp(stoneT(i % 4), '#8a8078'), R.range(0.16, 0.24)); }
  coals(g, 0, 0.02, 0, r * 0.85);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + R(); g.rod('bark', [Math.cos(a) * r * 0.7, 0.05, Math.sin(a) * r * 0.7], [Math.cos(a) * 0.08, 0.45 * r + 0.1, Math.sin(a) * 0.08], 0.06, CHAR[0], 5); }
}
export function coals(g, x, y, z, r, heat = 0.6) {
  const b = g.buf('ember'), o = b.n, n = 10, C = col('#ff5a18');
  g.v(b, x, y + 0.06, z, 0, 1, 0, C, 1, heat, 0);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; g.v(b, x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0, 1, 0, C, 1, heat * 0.3, 0); b.idx.push(o, o + 1 + ((i + 1) % n), o + 1 + i); }
}
/** Cook fire with a kettle on a tripod. */
export function cookfire(g, R) {
  firepit(g, R, 0.75);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.rod('iron', [Math.cos(a) * 1.0, 0, Math.sin(a) * 1.0], [0, 2.0, 0], 0.03, '#ffffff', 4); }
  g.rod('iron', [0, 2.0, 0], [0, 1.2, 0], 0.015, '#ffffff', 3);
  g.lathe('iron', [[0, 0.6], [0.3, 0.65], [0.45, 0.9], [0.4, 1.2], [0.43, 1.25], [0.37, 1.25], [0.36, 1.1]], 0, 0, 0, '#807870', 12);
  g.lathe('plain', [[0.37, 1.12], [0, 1.12]], 0, 0, 0, '#6a4020', 10);
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.5; g.in(Math.cos(a) * 2.2, 0, Math.sin(a) * 2.2, -a + Math.PI / 2, g => (i === 2 ? g.tube('bark', [[-0.8, 0.2, 0], [0.8, 0.2, 0]], 0.22, '#a08a70', 7, { cap: true }) : bench(g))); }
}
/** Open-sided shelter on posts. */
export function shelter(g, R, w = 5, d = 3.5, h = 2.8, c = '#8a7a60', roof) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl('wood', 0.09, 0.08, h + (sz < 0 ? 0.5 : 0), sx * w / 2, -0.1, sz * d / 2, WOOD[1], 6);
  g.box('wood', w + 0.4, 0.12, 0.12, 0, h - 0.2, d / 2, WOOD[1], { bev: 0 }); g.box('wood', w + 0.4, 0.12, 0.12, 0, h + 0.3, -d / 2, WOOD[1], { bev: 0 });
  if (roof) g.box('planks', w + 0.8, 0.08, d + 0.9, 0, h + 0.12, 0, roof, { rx: Math.atan2(0.5, d), bev: 0 });
  else awning(g, [-w / 2 - 0.2, h + 0.45, -d / 2 - 0.2], [w / 2 + 0.2, h + 0.45, -d / 2 - 0.2], [w / 2 + 0.2, h - 0.05, d / 2 + 0.3], [-w / 2 - 0.2, h - 0.05, d / 2 + 0.3], c, { ph: R(), drop: 0.18 });
}
/** Stack of sawn planks on bearers. */
export function planks(g, R, len = 4, layers = 8) {
  for (const s of [-1, 1]) g.box('wood', 0.2, 0.2, 1.6, s * len * 0.35, 0, 0, WOOD[3], { bev: 0 });
  for (let k = 0; k < layers; k++) for (let i = 0; i < 4; i++) g.box('wood', len * R.range(0.95, 1.02), 0.09, 0.32, R.range(-0.1, 0.1), 0.2 + k * 0.13, (i - 1.5) * 0.36, tint('#b09878', R.range(0.8, 1.1)), { bev: 0 });
}
export function logs(g, R, len = 5, n = 4) {
  for (let row = 0; row < n; row++) for (let i = 0; i < n - row; i++) { const z = (i - (n - row - 1) / 2) * 0.52, y = 0.25 + row * 0.44, o = R.range(-0.3, 0.3), r = R.range(0.22, 0.27);
    g.in(o, y, z, 0, g => { g.lathe('bark', [[r, -len / 2], [r * 0.92, len / 2]], 0, 0, 0, tint('#b09880', R.range(0.8, 1.1)), 8); g.lathe('plain', [[r * 0.92, len / 2], [0, len / 2]], 0, 0, 0, '#a88a68', 8); g.lathe('plain', [[0, -len / 2], [r, -len / 2]], 0, 0, 0, '#a88a68', 8); }, 1, 0, Math.PI / 2); }
}
/** Trestle. */
export function trestle(g, w = 2.4, h = 0.9) { g.box('wood', w, 0.14, 0.16, 0, h - 0.14, 0, WOOD[1], { bev: 0 }); for (const s of [-1, 1]) for (const q of [-1, 1]) g.beam('wood', [s * w * 0.4, 0, q * 0.4], [s * w * 0.38, h - 0.1, 0], 0.09, 0.09, WOOD[3]); }
/** Timber hoist for lifting bridge beams. */
export function hoist(g, R, h = 8) {
  for (const s of [-1, 1]) { g.beam('wood', [s * 2, -0.3, -1], [s * 0.3, h, 1.5], 0.25, 0.25, WOOD[1]); g.beam('wood', [s * 1.5, -0.3, -4], [s * 0.2, h * 0.95, 1.3], 0.2, 0.2, WOOD[3]); }
  g.box('wood', 3.2, 0.2, 0.2, 0, h * 0.3, -0.25, WOOD[0], { bev: 0 }); g.box('wood', 1.2, 0.3, 0.4, 0, h - 0.2, 1.5, WOOD[0], { bev: 0 });
  g.rod('plain', [0, h, 1.7], [0, 3.2, 1.7], 0.03, '#6a5a44', 4); g.in(0, 2.6, 1.7, 0.3, g => logs(g, R, 4.5, 2));
  for (const s of [-1, 1]) g.rod('plain', [0, 3.4, 1.7], [s * 1.2, 3.0, 1.7 - s * 0.37], 0.02, '#6a5a44', 3);
}
/** Washing or hides strung between posts. */
export function line(g, R, len = 5, cols = ['#8a8070', '#6a5a48', '#5a6070']) {
  for (const s of [-1, 1]) g.cyl('wood', 0.06, 0.05, 2.3, s * len / 2, -0.1, 0, WOOD[1], 5);
  const pts = sag([-len / 2, 2.1, 0], [len / 2, 2.1, 0], 0.3, 9); g.tube('plain', pts, 0.012, '#6a5a44', 3);
  for (let i = 1; i < 7; i++) if (R() < 0.8) { const p = pts[i], w = len / 9; const P = G(2, 3, (u, v) => [p[0] + u * w, p[1] - v * (0.6 + (i % 3) * 0.25) - u * 0.02, 0.02]); g.grid('canvas', P, R.pick(cols), { uv: (a, j) => [j / 3, i * 0.13] }); }
}

/** Heavy storm wagon: a timber box on six wheels under an armoured, rounded roof. Along z. */
export function stormwagon(g, R, { c = '#8a7a60', caged = false, l = 5 } = {}) {
  const w = 2.3;
  g.box('planks', w, 0.25, l, 0, 0.85, 0, WOOD[1], { bev: 0.02 });
  for (const s of [-1, 1]) for (const z of [-l * 0.36, 0, l * 0.36]) g.in(s * (w / 2 + 0.12), 0.6, z, 0, g => { g.lathe('wood', [[0.5, -0.07], [0.6, -0.07], [0.6, 0.07], [0.5, 0.07], [0.5, -0.07]], 0, 0, 0, WOOD[3], 14); g.lathe('iron', [[0.61, -0.05], [0.61, 0.05]], 0, 0, 0, '#ffffff', 14); g.cyl('wood', 0.12, 0.12, 0.3, 0, -0.15, 0, WOOD[3], 6); for (let k = 0; k < 4; k++) g.box('wood', 1.05, 0.05, 0.06, 0, -0.025, 0, WOOD[1], { ry: (k * Math.PI) / 4, bev: 0 }); }, 1, 0, Math.PI / 2);
  const roofP = G(8, 6, (u, v) => { const a = u * Math.PI; return [Math.cos(a) * (w / 2 + 0.1), 2.3 + Math.max(0, Math.sin(a)) ** 0.8 * 1.0 - (caged ? 0 : Math.abs(Math.sin(v * Math.PI * 5)) * 0.04), (v - 0.5) * (l + 0.2)]; });
  if (caged) {
    g.grid('planks', roofP, '#7a6450');
    for (const s of [-1, 1]) { for (let z = -l / 2; z <= l / 2 + 0.01; z += 0.28) g.box('iron', 0.04, 1.25, 0.04, s * w / 2, 1.1, z, '#a09890', { bev: 0 }); g.box('wood', 0.1, 0.1, l, s * w / 2, 2.25, 0, WOOD[3], { bev: 0 }); }
    for (const s of [-1, 1]) for (let x = -w / 2; x <= w / 2; x += 0.28) g.box('iron', 0.04, 1.25, 0.04, x, 1.1, s * l / 2, '#a09890', { bev: 0 });
  } else {
    for (const s of [-1, 1]) g.box('planks', 0.1, 1.25, l, s * w / 2, 1.1, 0, tint(WOOD[0], 0.95), { bev: 0 });
    g.box('planks', w, 1.25, 0.1, 0, 1.1, l / 2, WOOD[0], { bev: 0 }); g.box('plain', w - 0.1, 1.25, 0.05, 0, 1.1, -l / 2 + 0.3, '#15100c', { bev: 0 });
    g.grid('canvas', roofP, c, { uv: () => [0.05, 0.3], c: (i, j) => tint(c, j % 2 ? 0.9 : 1) });
    for (let k = 0; k <= 5; k++) g.tube('wood', roofP[0].map((p, i) => [p[0] * 1.02, p[1] + 0.02, (k / 5 - 0.5) * l]), 0.04, WOOD[3], 4);
    for (const s of [-1, 1]) for (let k = -2; k <= 2; k++) g.box('iron', 0.04, 1.25, 0.08, s * (w / 2 + 0.06), 1.1, k * 1.1, '#ffffff', { bev: 0 });
    const cap = roofP[6]; for (let i = 0; i < 8; i++) g.tri('planks', [0, 2.3, cap[0][2] - 0.1], [cap[i][0], cap[i][1], cap[i][2] - 0.1], [cap[i + 1][0], cap[i + 1][1], cap[i + 1][2] - 0.1], WOOD[1]);
  }
  g.beam('wood', [0, 0.9, l / 2], [0, 0.5, l / 2 + 2.6], 0.14, 0.14, WOOD[3]); g.box('wood', 1.8, 0.12, 0.12, 0, 0.5, l / 2 + 2.3, WOOD[3], { bev: 0 });
}

// ------------------------------------------------------------------ wreckage of war
/** A cart thrown on its side and broken. */
export function wreck(g, R, burnt = true) {
  const C = () => (burnt ? R.pick(CHAR) : R.pick(WOOD));
  g.in(0, 0.9, 0, 0, g => {
    for (let i = 0; i < 6; i++) if (R() < 0.85) g.box('planks', 0.3, 0.08, R.range(1.8, 3.2), -0.8 + i * 0.32, 0, R.range(-0.3, 0.3), C(), { bev: 0 });
    for (const s of [-1, 1]) g.box('planks', 0.08, 0.5, R.range(1.5, 3), s * 0.95, 0.05, 0, C(), { bev: 0 });
    g.in(1.15, -0.2, 0.8, 0, g => { g.lathe('wood', [[0.5, -0.05], [0.6, -0.05], [0.6, 0.05], [0.5, 0.05], [0.5, -0.05]], 0, 0, 0, C(), 12); for (let k = 0; k < 3; k++) g.box('wood', 1.05, 0.05, 0.06, 0, -0.02, 0, C(), { ry: k, bev: 0 }); }, 1, 0, Math.PI / 2);
    g.beam('wood', [0, 0, 1.5], [0.3, -0.3, 3.4], 0.12, 0.12, C());
  }, 1, 0.1, 1.1);
  for (let i = 0; i < 7; i++) g.box('planks', 0.25, 0.06, R.range(0.8, 2), R.range(-2, 2), 0.02, R.range(-2, 2), C(), { ry: R() * 3, bev: 0 });
  if (burnt) coals(g, 0, 0.03, 0, 1.6, 0.55);
}
/** Heap of charred timbers. */
export function pyre(g, R, r = 2) {
  coals(g, 0, 0.04, 0, r * 1.1, 0.7);
  for (let i = 0; i < 12; i++) { const a = R() * TAU, d = R() * r * 0.6, b = R() * TAU, L = R.range(1.2, 2.6) * r * 0.6; const x = Math.cos(a) * d, z = Math.sin(a) * d;
    g.beam('bark', [x - Math.cos(b) * L / 2, 0.05, z - Math.sin(b) * L / 2], [x + Math.cos(b) * L / 2, R.range(0.3, 1.1) * r * 0.6, z + Math.sin(b) * L / 2], 0.22, 0.2, R.pick(CHAR)); }
  for (let i = 0; i < 6; i++) { const a = R() * TAU; ember(g, [Math.cos(a) * r * 0.5, 0.1, Math.sin(a) * r * 0.5], [Math.cos(a) * 0.2, r * 0.5, Math.sin(a) * 0.2], 0.09); }
}
export function ember(g, a, b, r, heat = 0.55) { g.tube('ember', [a, b], r, '#ff4a10', 5, { uv: () => [heat, 0] }); }

/** Broken siege engine. */
export function siegeEngine(g, R, burnt = true) {
  const C = () => (burnt ? R.pick(CHAR) : R.pick(WOOD));
  for (const s of [-1, 1]) { g.beam('wood', [s * 1.6, 0.5, -3.5], [s * 1.6, 0.5, 3.5], 0.35, 0.35, C()); g.beam('wood', [s * 1.6, 0.5, -1.5], [s * 1.3, 5, 0], 0.3, 0.3, C()); g.beam('wood', [s * 1.6, 0.5, 1.8], [s * 1.3, s > 0 && burnt ? 3 : 5, s > 0 && burnt ? 0.8 : 0], 0.3, 0.3, C());
    for (const z of [-2.6, 2.6]) g.in(s * 1.9, 0.6, z, 0, g => g.lathe('wood', [[0, -0.1], [0.6, -0.1], [0.6, 0.1], [0, 0.1]], 0, 0, 0, C(), 10), 1, 0, Math.PI / 2); }
  for (const z of [-3, 0, 3]) g.box('wood', 3.4, 0.3, 0.3, 0, 0.4, z, C(), { bev: 0 });
  g.beam('wood', [0.3, 0.3, -6], [-0.2, 7.5, 3.5], 0.35, 0.4, C()); g.box('planks', 1.6, 1.5, 1.4, -0.2, 5.6, 3.6, C(), { rx: 0.3, bev: 0 });
  g.rod('wood', [-1.5, 5, 0], [1.5, burnt ? 3.2 : 5, burnt ? 0.7 : 0], 0.15, C(), 6);
  if (burnt) { coals(g, 0, 0.04, 0, 3, 0.6); ember(g, [0.25, 1, -5.1], [0.1, 3.5, -1.8], 0.24, 0.4); ember(g, [-1.55, 1, -1.3], [-1.45, 2.8, -0.7], 0.2, 0.4); }
}
/** Collapsed, scorched tent. */
export function burntTent(g, R, c = '#5a4a3c') {
  g.rod('wood', [0, 0, -2], [0.3, 2.2, -1.8], 0.05, CHAR[0], 5); g.rod('wood', [0.2, 0, 2], [1.2, 0.9, 1.2], 0.05, CHAR[0], 5);
  const P = G(8, 6, (u, v) => { const s = u * 2 - 1, top = lerp(2.1, 0.5, v); return [s * 1.9 + 0.3, Math.max(0.03, top * (1 - Math.abs(s)) ** 1.5 * (1 - 0.4 * Math.sin(v * Math.PI)) + gn(u * 5, v * 5) * 0.1), (v - 0.5) * 4]; });
  g.grid('rag', P, c, { uv: (i, j) => [0.25 + (j / 6) * 0.6 + Math.abs(i / 8 - 0.5) * 0.3, 0.4] });
  coals(g, 0.4, 0.04, 1, 1.2, 0.5);
}
/** Fallen masonry: courses of blocks stepping down to a broken end, with rubble at the foot. Along x. */
export function ruinWall(g, R, { len = 7, h = 3.5, d = 1, c = '#a8a094', lod = 0, arch = false } = {}) {
  const C = col(c), bh = lod ? 0.8 : 0.5, bw = lod ? 1.6 : 1.0, seed = R() * 40, n = Math.round(len / bw);
  const top = x => h * clamp(0.25 + 0.9 * vn(x * 0.35 + seed, seed) + 0.25 * Math.sin((x / len) * 3), 0.15, 1.1);
  for (let row = 0; row * bh < h * 1.1; row++) for (let i = 0; i < n + (row % 2); i++) {
    const x0 = Math.max(-len / 2, -len / 2 + (i - (row % 2) * 0.5) * (len / n)), x1 = Math.min(len / 2, -len / 2 + (i + 1 - (row % 2) * 0.5) * (len / n)), x = (x0 + x1) / 2, y = row * bh;
    if (x1 - x0 < 0.1 || y > top(x)) continue;
    if (arch && Math.abs(x) < 1.1 && y < 2.2 - Math.abs(x) * 0.6) continue;
    const edge = y + bh > top(x);
    g.box('stone', x1 - x0 - 0.03, bh - 0.02, d * R.range(0.94, 1.04), x, y - (row ? 0 : 0.0), R.range(-0.03, 0.03), tint(C, R.range(0.78, 1.08)), { bev: edge && !lod ? 0.05 : 0, ry: edge ? R.range(-0.08, 0.08) : 0, ao: 0.65 + 0.35 * ss(0, 1.5, y) });
  }
  g.box('stone', len, 0.6, d, 0, -0.6, 0, tint(C, 0.7), { bev: 0 });
  for (let i = 0; i < len * (lod ? 0.8 : 2.2); i++) { const s = R.range(0.25, 0.6), x = R.range(-len / 2, len / 2), z = (R() < 0.5 ? -1 : 1) * (d / 2 + R() ** 2 * 1.8); g.box('stone', s * 1.5, s * 0.8, s, x, -0.05, z, tint(C, R.range(0.7, 1)), { ry: R() * 3, rx: R.range(-0.3, 0.3), bev: 0 }); }
}
/** Snapped column with its drums lying beside it. */
export function brokenColumn(g, R, { r = 0.55, h = 4, c = '#b8b0a0', fallen = true } = {}) {
  const C = col(c);
  g.box('stone', r * 2.8, 0.5, r * 2.8, 0, -0.1, 0, tint(C, 0.85), { bev: 0.04 });
  g.lathe('ashlar', [[r * 1.25, 0.4], [r * 1.25, 0.55], [r * 1.05, 0.7]], 0, 0, 0, C, 14);
  const n = 14, P = [];
  for (let j = 0; j <= 3; j++) P.push(Array.from({ length: n }, (_, i) => { const a = (-i / n) * TAU, y = j < 3 ? 0.7 + ((h - 0.7) * j) / 3 : h + Math.cos(a) * r * 0.7 + hash1(i + h) * 0.3; return [Math.cos(a) * r * (i % 2 ? 0.95 : 1), y, Math.sin(a) * r * (i % 2 ? 0.95 : 1)]; }));
  P.push(P[3].map(p => [p[0] * 0.1, h - 0.1, p[2] * 0.1]));
  g.grid('ashlar', P, C, { ao: (i, j) => (j ? 1 : 0.7) });
  if (fallen) for (let k = 0; k < 2; k++) g.in(r * 2.5 + k * 1.5, r * 0.8, R.range(-0.5, 0.5), R.range(-0.5, 0.5), g => g.lathe('ashlar', [[0, -0.6], [r, -0.6], [r, 0.6], [0, 0.6]], 0, 0, 0, tint(C, 0.9), 12), 1, 0, Math.PI / 2);
}
/** Ribs of some great beast half sunk in the ground. Along z. */
export function greatRibs(g, R, { len = 14, r = 4, c = '#b8ac94' } = {}) {
  const C = col(c), n = Math.round(len / 1.3), spine = t => [Math.sin(t * 2.5) * r * 0.4, r * (0.5 + 0.75 * Math.sin(t * Math.PI) ** 0.7) - 0.5, (t - 0.5) * len];
  g.tube('hide', Array.from({ length: 12 }, (_, i) => spine(i / 11)), t => r * (0.06 + 0.06 * Math.sin(t * Math.PI)), tint(C, 0.85), 7);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, p = spine(t), k = r * (0.45 + 0.6 * Math.sin(t * Math.PI));
    g.ball('hide', r * 0.13, p[0], p[1], p[2], tint(C, 0.9), [1.2, 1, 0.8], 6); g.rod('hide', p, [p[0], p[1] + r * 0.35, p[2] - 0.2], r * 0.06, C, 4, 0.02);
    for (const s of [-1, 1]) { if (R() < 0.15) continue; const br = R() < 0.25 ? 0.55 : 1; const pts = curve([p, [p[0] + s * k * 0.7, p[1] + k * 0.05, p[2]], [p[0] + s * k * 1.05, p[1] * 0.55, p[2] - 0.3], [p[0] + s * k * 0.85, -0.4, p[2] - 0.6]], 9).slice(0, Math.ceil(9 * br));
      g.tube('hide', pts, q => r * 0.055 * (1 - q * 0.6), tint(C, R.range(0.85, 1.05)), 5, { ao: (a, j) => 1 - (j / 9) * 0.4 }); }
  }
}
/** Plates of a thunderclast or greatshell left where it fell. */
export function carapace(g, R, { r = 3, c = '#6a4a40', n = 5 } = {}) {
  for (let k = 0; k < n; k++) {
    const z = (k - n / 2) * r * 0.55, rr = r * (1 - Math.abs(k - n / 2 + 0.5) / n);
    const P = G(10, 3, (u, v) => { const a = lerp(0.1, Math.PI - 0.1 - (k % 2) * 0.5, u), q = rr * (1 - v * 0.18); return [Math.cos(a) * q, Math.sin(a) * q * 0.8 - 0.3 + (v === 0 ? 0.1 : 0), z + v * r * 0.75 + Math.sin(u * 20) * 0.05]; });
    g.grid('hide', P, c, { c: (i, j) => tint(c, j === 0 ? 1.3 : 0.8 + 0.2 * hash1(i + k * 9)), ao: (i, j) => 1 - j * 0.15, uv: () => [0.4, 0] });
    g.rod('hide', [0, rr * 0.8 - 0.4, z + 0.3], [0, rr * 0.8 + r * 0.3, z - 0.4], r * 0.1, tint(c, 1.2), 5, 0.01);
  }
}
/** Dead, burnt tree. */
export function deadTree(g, R, h = 6, c = '#4a4038') {
  const limb = (p, d, L, r, depth) => {
    const pts = [p]; let q = p.slice(), dir = d.slice();
    for (let i = 0; i < 4; i++) { dir = [dir[0] + R.range(-0.3, 0.3), dir[1] + R.range(-0.1, 0.2), dir[2] + R.range(-0.3, 0.3)]; const l = Math.hypot(...dir); q = q.map((v, k) => v + (dir[k] / l) * L / 4); pts.push(q); }
    g.tube('bark', pts, t => r * (1 - t * 0.75) + 0.01, c, depth ? 4 : 7);
    if (depth < 2) for (let i = 0; i < (depth ? 2 : 5); i++) { const a = R() * TAU, s = pts[2 + (i % 3)]; limb(s, [Math.cos(a), R.range(0.3, 1), Math.sin(a)], L * R.range(0.35, 0.55), r * 0.45, depth + 1); }
  };
  limb([0, -0.3, 0], [R.range(-0.2, 0.2), 1, R.range(-0.2, 0.2)], h * 0.75, h * 0.06, 0);
}

// ------------------------------------------------------------------ small things strewn about
export const stoneT = k => template('stone' + k, g => boulder(g, k + 3, { detail: k < 4 ? 1 : 2, s: [1, 0.55 + (k % 3) * 0.15, 0.8] }));
export const slabT = k => template('slab' + k, g => boulder(g, k + 20, { detail: 1, s: [1.2, 0.3, 0.6 + k * 0.1], cuts: 12, rough: 0.4, strata: 0 }));
export const chipT = k => template('chip' + k, g => boulder(g, k + 40, { detail: 0, s: [1, 0.6, 0.8], cuts: 3 }));
export const rockT = k => template('rock' + k, g => { boulder(g, k + 60, { detail: 3, s: [1.5, 1.15, 1.25], cuts: 10, strata: 0.05 }); g.in(1.3, -0.1, 0.6, 1, g => boulder(g, k + 70, { detail: 1, s: [0.6, 0.45, 0.5] })); });
export const longRockT = k => template('lrock' + k, g => { boulder(g, k + 80, { detail: 3, s: [2.3, 1.0, 1.35], cuts: 10, strata: 0.07 }); g.in(2.0, -0.1, 0.6, 1, g => boulder(g, k + 90, { detail: 2, s: [0.8, 0.6, 0.7] })); g.in(-1.6, -0.1, -0.8, 2, g => boulder(g, k + 95, { detail: 1, s: [0.6, 0.4, 0.5] })); });

/** One rockbud: a ribbed shell split at the crown. */
export function bud(g, x, y, z, r, c, seed = 0, seg = 10, open = 0.3) {
  const C = col(c), P = [], rows = seg > 7 ? 4 : 3;
  for (let j = 0; j <= rows; j++) { const t = j / rows, a = t * 1.45; P.push(Array.from({ length: seg }, (_, i) => { const th = (-i / seg) * TAU, rib = i % 2 ? 0.9 : 1.04, rr = Math.cos(a) ** 0.8 * r * rib * (1 + 0.06 * Math.sin(th * 3 + seed)); return [x + Math.cos(th) * rr, y + Math.sin(a) * r * 1.05 - r * 0.12, z + Math.sin(th) * rr]; })); }
  P.push(P[rows].map(p => [lerp(x, p[0], 0.5), y + r * (0.95 - open * 0.4), lerp(z, p[2], 0.5)]));
  g.grid('hide', P, C, { close: true, c: (i, j) => (j > rows ? col('#2a2018') : tint(C, (i % 2 ? 0.72 : 1.05) * (0.8 + 0.3 * (j / rows)))), ao: (i, j) => (j > rows ? 0.3 : 0.5 + 0.5 * (j / rows)), uv: () => [0.05, 0] });
}
/** A curling vine lying out from a bud. */
export function tendril(g, R, x, y, z, a, L, c, w = 0.06, lift = 0.3) {
  const pts = [], ph = R() * 6; for (let i = 0; i <= 6; i++) { const t = i / 6, b = a + Math.sin(t * 4 + ph) * 0.35; pts.push([x + Math.cos(b) * L * t, Math.max(0.02, y * (1 - t) ** 2 + Math.sin(t * Math.PI) * lift * 0.3), z + Math.sin(b) * L * t]); }
  const P = pts.map((p, i) => { const q = pts[Math.min(6, i + 1)], o = pts[Math.max(0, i - 1)], dx = q[0] - o[0], dz = q[2] - o[2], l = Math.hypot(dx, dz) || 1, ww = w * (1 - i / 7) * (i % 2 ? 1.6 : 1); return [[p[0] - (dz / l) * ww, p[1], p[2] + (dx / l) * ww], [p[0] + (dz / l) * ww, p[1] + 0.01, p[2] - (dx / l) * ww]]; });
  g.grid('vine', P, c, { n: () => [0, 1, 0], uv: (i, j) => [0.2, j / 6], c: (i, j) => tint(c, 0.7 + j * 0.08) });
}
export const BUDS = ['#7a6654', '#6a5a4c', '#80684f', '#625850', '#76594a'];
export const budT = (k, vines = true, lo = false) => template(`bud${k}${vines}${lo}`, g => {
  const R = rng(k * 13 + 1), n = lo ? 3 : 3 + (k % 2), base = BUDS[k % BUDS.length];
  for (let i = 0; i < n; i++) { const a = i * 2.4, d = i ? 0.35 + i * 0.13 : 0, r = i ? R.range(0.14, 0.3) : 0.42, x = Math.cos(a) * d, z = Math.sin(a) * d; bud(g, x, 0, z, r, tint(base, R.range(0.85, 1.15)), i, lo ? 6 : 8);
    if (vines && i < (lo ? 1 : 3)) { for (let v = 0; v < (lo ? 4 : 5); v++) tendril(g, R, x, r * 0.85, z, R() * TAU, R.range(0.6, 1.3) * (r / 0.4 + 0.3), R.pick(['#5c7a2a', '#6e7e30', '#4a6a2a', '#7e7a34']), 0.07 * (r / 0.4 + 0.4));
      // a tuft of shoots from the crown
      for (let v = 0; v < (lo ? 3 : 6); v++) { const b = R() * TAU, L = r * R.range(0.7, 1.3), dx = Math.cos(b), dz = Math.sin(b), w = r * 0.16; g.grid('vine', [0, 0.5, 1].map(t => { const o = L * t * 0.7, y = r * 0.85 + L * (t - t * t * 0.6) * 1.2, ww = w * (1 - t * 0.9); return [[x + dx * o - dz * ww, y, z + dz * o + dx * ww], [x + dx * o + dz * ww, y, z + dz * o - dx * ww]]; }), R.pick(['#6a8a30', '#7a8a38', '#58802e']), { uv: (p, j) => [0.2, j / 2], n: () => [dx * 0.4, 1, dz * 0.4] }); } } }
});
/** Chrysalis of a greatshell: a lumpen, armoured mound crusted like stone. */
export function chrysalis(g, R) {
  const seg = 32, rows = 14, P = [], K = [];
  for (let j = 0; j <= rows; j++) { const t = j / rows, a = t * 1.55, row = [], kr = [];
    for (let i = 0; i < seg; i++) { const th = (-i / seg) * TAU, cx = Math.cos(th) * Math.cos(a), cz = Math.sin(th) * Math.cos(a), cy = Math.sin(a);
      // overlapping scutes
      const u = (i / seg) * 9 + (Math.floor(t * 5) % 2) * 0.5, v = t * 5, sc = Math.sin((u % 1) * Math.PI) * Math.sin((v % 1) * Math.PI);
      const lump = gn(cx * 1.6 + 3, cz * 1.6 + cy * 1.3) * 0.12, rr = (1 + lump + sc * 0.06) * Math.cos(a) ** 0.85;
      row.push([Math.cos(th) * rr * 2.05, cy * 2.7 * (1 + lump) - 0.25 + Math.sin(th) * 0.25 * t, Math.sin(th) * rr * 2.6]); kr.push(sc); }
    P.push(row); K.push(kr); }
  g.grid('hide', P, '#6e5c50', { close: true, c: (i, j) => mixc('#4a3e38', '#85705e', K[j][i] * 0.7 + 0.3 * vn(i * 0.4, j * 0.4)), ao: (i, j) => (0.5 + 0.5 * ss(0, 4, j)) * (0.75 + 0.25 * K[j][i]), uv: () => [0.15, 0] });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; g.in(Math.cos(a) * 2.0, 0, Math.sin(a) * 2.5, a, g => g.stamp(stoneT(i % 4)), R.range(0.3, 0.7)); }
}
/** Shalebark: ruffled fans of stony growth. */
export function shale(g, R, { n = 7, h = 1, pal = ['#a8604a', '#b88a50', '#7a8a5a', '#8a6a80', '#b0a070'], lo = false } = {}) {
  const c0 = R.pick(pal), c1 = R.pick(pal);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + R(), hh = h * R.range(0.45, 1.1), d = R.range(0.05, 0.35) * h, C = mixc(c0, c1, R() * 0.6), ph = R() * 6, span = R.range(1.2, 2.2);
    const P = G(lo ? 5 : 10, lo ? 2 : 4, (u, v) => { const th = a + (u - 0.5) * span, rr = d + v * hh * 0.45 + Math.sin(u * 14 + ph) * 0.06 * hh * v; return [Math.cos(th) * rr, v * hh * (0.8 + 0.2 * Math.sin(u * Math.PI)) + Math.sin(u * 14 + ph) * 0.04 * v - 0.05, Math.sin(th) * rr]; });
    const rows = P.length - 1; g.grid('hide', P, C, { c: (i, j) => tint(C, 0.55 + 0.65 * (j / rows)), ao: (i, j) => 0.45 + 0.55 * (j / rows), uv: () => [0.1, 0] });
  }
}
export const shaleT = (k, lo) => template(`shale${k}${lo}`, g => shale(g, rng(k + 300), { lo, pal: [['#a8604a', '#b88a50', '#9a5040'], ['#7a8a5a', '#a09a60', '#6a7a58'], ['#8a6a80', '#a87068', '#b09070']][k % 3] }));

/** Arrow or javelin stuck in the ground. */
export const arrowT = k => template('arrow' + k, g => { const R = rng(k + 9); for (let i = 0; i < 3; i++) { const x = R.range(-0.5, 0.5), z = R.range(-0.5, 0.5), t = [x + R.range(0.1, 0.35), 0.6, z + R.range(-0.15, 0.15)]; g.rod('wood', [x, -0.05, z], t, 0.012, '#a08868', 3); g.box('plain', 0.01, 0.14, 0.06, t[0] - 0.02, 0.46, t[2], '#b0a898', { bev: 0, rz: -0.35 }); } });

