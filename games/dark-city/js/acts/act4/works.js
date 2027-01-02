// The vocabulary of the city's fringe: ironwork, gooseneck lamps, heaps of spoil, half-made buildings.
import { TAU, H, glow, noise2 } from './build.js';
import * as A from './arch.js';

export const M = {
  stone: ['stone', { color: 0x5e5c50, grime: 1.4 }],
  trim: ['limestone', { color: 0x6e6a5a, grime: 1.3 }],
  brick: ['brickDark', { color: 0x4c4238, grime: 1.3 }],
  brick2: ['brick', { color: 0x5e4c3e, grime: 1.4 }],
  conc: ['concrete', { color: 0x58584e, seam: [3, 2.4, 0.01], grime: 1.5 }],
  conc2: ['concrete', { color: 0x44463e, seam: false, grime: 1.5 }],
  iron: ['iron', { color: 0x2c2c28 }],
  rust: ['rust', { color: 0x503c2e }],
  wood: ['wood', { color: 0x40362a, grime: 1.4 }],
  corr: ['corrugated', { color: 0x4a4a40, grime: 1.5 }],
  paint: ['painted', { color: 0x6a6038, seam: false, wear: 1.8 }],
  dark: 0x080808,
};
export const LAMP = 0xffd890;

// A shaded lamp on a curved neck, in a wall frame. The bulb hangs at (x, y, out).
export function gooseneck(m, x, y, out = 0.9, o = {}) {
  const mat = o.mat || M.iron;
  m.box(mat, 0.16, 0.3, 0.06, x, y + 0.3, 0.03);
  m.tube(mat, [[x, y + 0.3, 0], [x, y + 0.55, out * 0.25], [x, y + 0.7, out * 0.65], [x, y + 0.55, out * 0.95], [x, y + 0.3, out]], 0.025, { seg: 6, cuts: 12 });
  shade(m, x, y + 0.3, out, o);
}
// Enamel shade with its top at y; the bulb sits 0.25 below.
export function shade(m, x, y, z, o = {}) {
  const r = o.r || 0.32;
  m.lathe(o.shade || ['enamel', { color: 0x2a3028, side: 'double' }], [[r, -0.24], [r * 0.95, -0.2], [r * 0.5, -0.1], [r * 0.2, -0.02], [r * 0.15, 0.05], [0, 0.06]], x, y, z, { seg: 16 });
  m.noShadow(() => { m.cyl(o.off ? 0x403c34 : glow(o.col || LAMP, o.k || 3), r * 0.9, 0.01, x, y - 0.235, z, { seg: 14 }); m.ball(o.off ? 0x403c34 : glow(o.col || LAMP, (o.k || 3) * 2), 0.06, x, y - 0.26, z, { seg: 8 }); });
}
// A lamp on its own post, reaching toward local +z.
export function postLamp(m, x, y, z, yaw = 0, h = 4.4, o = {}) {
  m.at(x, y, z, yaw, () => {
    m.lathe(M.iron, [[0.16, 0], [0.16, 0.2], [0.1, 0.35], [0.08, 1.1], [0.1, 1.15], [0.06, 1.25], [0.05, h]], 0, 0, 0, { seg: 10 });
    gooseneck(m, 0, h - 0.5, o.out || 1.1, o);
  });
}
// Timber telegraph pole with cross arms.
export function pole(m, x, y, z, h = 8, yaw = 0, lean = 0) {
  m.at(x, y, z, yaw, () => {
    m.cyl(M.wood, 0.16, h, 0, 0, 0, { r2: 0.11, seg: 8 });
    for (const [dy, w] of [[0.5, 2.2], [1.2, 1.6]]) {
      m.box(M.wood, w, 0.12, 0.12, 0, h - dy, 0.14);
      if (!m.lo) for (let i = -2; i <= 2; i++) if (i) m.cyl(0x8a9080, 0.05, 0.14, i * w / 5, h - dy + 0.06, 0.14, { seg: 6 });
    }
  }, lean, lean * 0.5);
}
// A heap of spoil, coal or gravel.
export function heap(m, mat, x, y, z, R, h, seed = 1, o = {}) {
  const n = noise2(seed), seg = m.lo ? 12 : 22, sx = o.sx || 1, sz = o.sz || 1;
  m.grid(mat, seg, m.lo ? 4 : 7, (u, v) => {
    const a = u * TAU, q = 1 - v, w = 1 + (n(Math.cos(a) * 1.5 + 5, Math.sin(a) * 1.5 + 5) - 0.5) * 0.5;
    const px = Math.cos(a) * R * q * w * sx, pz = Math.sin(a) * R * q * w * sz;
    return [x + px, y - 0.1 + h * (1 - q) ** 1.3 * (0.8 + n(px * 0.8, pz * 0.8) * 0.5), z + pz];
  }, { flip: true, su: R * 6, sv: R });
}
// Iron handrail of the quayside, two tubes on posts.
export function quayRail(m, path, y = 0, mat = M.paint, o = {}) { A.railing(m, mat, path, y, o.h || 1.05, { round: true, t: 0.07, gap: o.gap || 2, rails: [1, 0.55] }); }
// Stacked pipes lying along local z.
export function pipeStack(m, x, y, z, yaw, n = 4, r = 0.3, L = 5, mat = M.rust) {
  m.at(x, y, z, yaw, () => {
    for (let row = 0; row < n; row++) for (let i = 0; i < n - row; i++) {
      const px = (i - (n - row - 1) / 2) * r * 2.02, py = r + row * r * 1.74, pz = (m.r() - 0.5) * 0.6;
      m.cyl(mat, r, L, px, py, pz, { axis: 'z', seg: 12, open: true });
      m.cyl(M.dark, r * 0.9, L - 0.5, px, py, pz, { axis: 'z', seg: 10 });
      if (!m.lo) for (const s of [-1, 1]) m.cyl(mat, r * 1.06, 0.12, px, py, pz + s * (L / 2 - 0.1), { axis: 'z', seg: 12, open: true });
    }
    for (const s of [-1, 1]) m.box(M.wood, n * r * 2.2, 0.12, 0.2, 0, 0.04, s * L * 0.3);
  });
}
// A pallet of bricks.
export function brickStack(m, x, y, z, yaw = 0, rows = 6) {
  m.at(x, y, z, yaw, () => {
    m.b(M.wood, 1.3, 0.12, 1.1);
    if (m.lo) { m.b(M.brick2, 1.2, rows * 0.15, 1.0, 0, 0.12, 0); return; }
    for (let j = 0; j < rows; j++) for (let i = 0; i < 4; i++) {
      if (j === rows - 1 && m.r() < 0.4) continue;
      const v = 0.75 + m.r() * 0.45, turn = j % 2;
      m.b(M.brick2, turn ? 1.2 : 0.28, 0.14, turn ? 0.23 : 1.0, turn ? 0 : -0.45 + i * 0.3, 0.12 + j * 0.15, turn ? -0.375 + i * 0.25 : 0, { col: [v, v, v], bevel: 0 });
    }
  });
}
// Timber baulks in a pile.
export function baulks(m, x, y, z, yaw, L = 4, n = 6) {
  m.at(x, y, z, yaw, () => { for (let i = 0; i < n; i++) { const v = 0.7 + m.r() * 0.5, row = i < 3 ? 0 : i < 5 ? 1 : 2, k = i - [0, 3, 5][row]; m.box(M.wood, 0.28, 0.24, L * (0.8 + m.r() * 0.3), (k - (2 - row) / 2) * 0.32, 0.12 + row * 0.25, (m.r() - 0.5) * 0.6, { ry: (m.r() - 0.5) * 0.12, col: [v, v, v] }); } });
}
// Cable drum.
export function spool(m, x, y, z, yaw = 0, r = 0.8) {
  m.at(x, y + r, z, yaw, () => { for (const s of [-1, 1]) m.cyl(M.wood, r, 0.08, s * 0.4, 0, 0, { axis: 'x', seg: 18 }); m.cyl(0x151515, r * 0.65, 0.75, 0, 0, 0, { axis: 'x', seg: 14 }); m.cyl(M.iron, 0.1, 1.1, 0, 0, 0, { axis: 'x', seg: 8 }); });
}
// Gas holder: a drum inside a cage of columns.
export function gasometer(m, x, y, z, R, h) {
  m.cyl(M.corr, R * 0.95, h * 0.6, x, y, z, { seg: 28 }); m.cyl(M.rust, R * 0.9, h * 0.3, x, y + h * 0.6, z, { seg: 28 });
  m.lathe(M.rust, [[R * 0.9, 0], [R * 0.6, R * 0.12], [0, R * 0.18]], x, y + h * 0.9, z, { seg: 28 });
  const n = m.lo ? 10 : 14;
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, b = (i + 1) / n * TAU, P = (t, yy) => [x + Math.cos(t) * R, y + yy, z + Math.sin(t) * R];
    m.b(M.iron, 0.7, h * 1.15, 0.7, ...P(a, 0), { bevel: 0 });
    for (const f of [0.4, 0.78, 1.14]) m.beam(M.iron, P(a, h * f), P(b, h * f), 0.4, 0.6, { bevel: 0 });
    if (!m.lo) { m.beam(M.iron, P(a, h * 0.4), P(b, h * 0.78), 0.15, 0.15, { bevel: 0 }); m.beam(M.iron, P(b, h * 0.4), P(a, h * 0.78), 0.15, 0.15, { bevel: 0 }); }
  }
}
// Dockside crane: portal legs, cab and a lattice jib reaching along local +z.
export function crane(m, x, y, z, yaw = 0, s = 1) {
  m.at(x, y, z, yaw, () => {
    for (const a of [-1, 1]) for (const b of [-1, 1]) m.beam(M.iron, [a * 3, 0, b * 3], [a * 1.8, 8, b * 1.8], 0.5, 0.5, { bevel: 0 });
    for (const a of [-1, 1]) { m.beam(M.iron, [a * 3, 1, -3], [a * 1.8, 7.5, 1.8], 0.2, 0.2, { bevel: 0 }); m.beam(M.iron, [-3, 1, a * 3], [1.8, 7.5, a * 1.8], 0.2, 0.2, { bevel: 0 }); }
    m.b(M.iron, 4.6, 0.8, 4.6, 0, 8, 0); m.b(M.rust, 3.4, 3.4, 5, 0, 8.8, -0.5); m.b(M.iron, 3.8, 0.3, 5.4, 0, 12.2, -0.5); m.b(M.conc2, 3, 2, 1.6, 0, 9, -3.8);
    m.noShadow(() => m.quad(glow(0xd8a050, 0.5), 2, 1, 0, 11, 2.02));
    m.at(0, 10, 2, 0, () => { for (const a of [-0.7, 0.7]) A.truss(m, M.iron, 20, 1.6, a, 0, 10, { ry: H, bay: 2.5, t: 0.15 }); }, -0.75);
    const tip = [0, 10 + Math.sin(0.75) * 20, 2 + Math.cos(0.75) * 20];
    m.rod(M.iron, [0, 15, -1], tip, 0.06); m.beam(M.iron, [0, 12, -1], [0, 15.5, -1], 0.5);
    m.rod(M.iron, tip, [0, 6, tip[2]], 0.05); m.box(M.iron, 0.7, 0.9, 0.5, 0, 5.8, tip[2]);
  }, 0, 0, s);
}
// Storage tank on legs or a plinth.
export function tank(m, x, y, z, R, h, mat = M.rust) {
  m.cyl(mat, R, h, x, y, z, { seg: 24 });
  m.lathe(mat, [[R * 1.02, 0], [R * 0.7, R * 0.18], [0, R * 0.3]], x, y + h, z, { seg: 24 });
  if (!m.lo) for (let t = 1.5; t < h; t += 2) m.cyl(M.iron, R * 1.01, 0.1, x, y + t, z, { seg: 24, open: true });
  m.at(x, y, z + R, 0, () => A.ladder(m, 0, 0, h + 0.5, 0.2));
}
// A skeleton of girders: a building that was begun and abandoned.
export function skeleton(m, x, y, z, w, d, floors, yaw = 0, r = m.r) {
  m.at(x, y, z, yaw, () => {
    const nx = Math.max(1, Math.round(w / 4)), nz = Math.max(1, Math.round(d / 4)), fh = 3.8, X = i => -w / 2 + i * w / nx, Z = j => -d / 2 + j * d / nz;
    const top = []; for (let i = 0; i <= nx; i++) { top.push([]); for (let j = 0; j <= nz; j++) top[i].push(Math.max(1, floors - Math.floor(r() * 2.5))); }
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const t = top[i][j] * fh + r() * 1.5;
      m.b(M.rust, 0.3, t, 0.3, X(i), 0, Z(j), { bevel: 0 }); m.b(M.conc, 0.8, 0.4, 0.8, X(i), 0, Z(j), { bevel: 0 });
      for (let f = 1; f <= top[i][j]; f++) {
        if (i < nx && top[i + 1][j] >= f) m.box(M.rust, w / nx, 0.35, 0.2, (X(i) + X(i + 1)) / 2, f * fh, Z(j), { bevel: 0 });
        if (j < nz && top[i][j + 1] >= f) m.box(M.rust, 0.2, 0.35, d / nz, X(i), f * fh, (Z(j) + Z(j + 1)) / 2, { bevel: 0 });
        if (i < nx && j < nz && r() < 0.35 && top[i + 1][j + 1] >= f) m.box(M.conc2, w / nx, 0.2, d / nz, (X(i) + X(i + 1)) / 2, f * fh + 0.2, (Z(j) + Z(j + 1)) / 2, { bevel: 0 });
        if (i < nx && j === nz && !m.lo && r() < 0.4) m.beam(M.rust, [X(i), (f - 1) * fh, Z(j)], [X(i + 1), f * fh, Z(j)], 0.1, 0.1, { bevel: 0 });
      }
    }
  });
}
// A blind mass with battered sides and a stepped crown. Faces local +z; its front stands on z = 0.
export function mass(m, mat, w, h, d, o = {}) {
  const bat = o.batter ?? 0.6, sk = o.skew || 0;
  // side profile extruded across the width
  m.ext(mat, [[-d, 0], [0, 0], [-bat, h], [-d, h + (o.tilt || 0)]], w, 0, 0, 0, { ry: -H });
  if (o.piers) { const n = o.piers; for (let i = 0; i <= n; i++) { const x = -w / 2 + 0.5 + i * (w - 1) / n; m.ext(o.trim || mat, [[-1.5, 0], [0.9, 0], [0.9, 1.2], [-bat * 0.7 + 0.1, h * 0.7], [-1.5, h * 0.75]], 0.8, x + sk, 0, 0, { ry: -H }); } }
  if (o.crown !== false) { m.b(o.trim || mat, w * 0.7, h * 0.12, d * 0.6, sk, h - 0.5, -d / 2 - 0.3, { bevel: 0 }); m.b(mat, w * 0.4, h * 0.1, d * 0.35, sk, h * 1.12 - 0.6, -d / 2 - 0.3, { bevel: 0 }); }
  if (o.band) m.box(o.trim || mat, w + 0.2, 0.4, 0.6, 0, o.band, -bat * o.band / h, { bevel: 0 });
}
// A front that is only a front, propped from behind like scenery.
export function flat(m, mat, w, h, o = {}) {
  const r = m.r, pts = [[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.8], [w * 0.3, h * 0.8], [w * 0.3, h], [-w * 0.1, h], [-w * 0.1, h * 0.9], [-w / 2, h * 0.9]];
  m.ext(mat, pts, 0.3, 0, 0, -0.15);
  for (let x = -w / 2 + 0.8; x < w / 2; x += 2.6) { m.beam(M.wood, [x, h * 0.7, -0.3], [x + (r() - 0.5), 0, -h * 0.45], 0.18, 0.18, { bevel: 0 }); m.beam(M.wood, [x, 0.1, -0.3], [x, 0.1, -h * 0.45], 0.15, 0.15, { bevel: 0 }); m.beam(M.wood, [x, h * 0.3, -0.3], [x, h * 0.3, -h * 0.26], 0.12, 0.12, { bevel: 0 }); }
  m.box(o.trim || M.trim, w * 0.4 + 0.3, 0.3, 0.6, w * 0.1, h, -0.1);
}
// Fence of corrugated sheets, some missing or askew.
export function hoarding(m, L, h = 2.6, mat = M.corr) {
  const r = m.r;
  for (let x = -L / 2; x < L / 2 - 0.3; x += 1.2) {
    if (r() < 0.08) continue;
    const v = 0.7 + r() * 0.5, hh = h * (0.85 + r() * 0.2);
    m.box(mat, 1.25, hh, 0.05, x + 0.6, hh / 2, (r() - 0.5) * 0.08, { rz: (r() - 0.5) * 0.06, rx: (r() - 0.5) * 0.08, col: [v, v, v], bevel: 0 });
  }
  for (let x = -L / 2; x <= L / 2; x += 2.4) m.b(M.wood, 0.14, h + 0.2, 0.14, x, 0, -0.12, { bevel: 0 });
  for (const y of [0.6, h - 0.5]) m.box(M.wood, L, 0.12, 0.06, 0, y, -0.06, { bevel: 0 });
}
// An iron stair climbing a wall along local x.
export function ironStair(m, x, y, rise, out = 1) {
  const run = rise * 1.3, n = Math.round(rise / 0.25);
  for (const z of [0.1, out]) m.beam(M.iron, [x, y, z], [x + run, y + rise, z], 0.06, 0.25, { bevel: 0 });
  for (let i = 0; i < n; i += m.lo ? 2 : 1) m.box(M.iron, 0.3, 0.04, out - 0.1, x + (i + 0.5) * run / n, y + (i + 1) * rise / n, (out + 0.1) / 2, { bevel: 0 });
  m.rod(M.iron, [x, y + 1, out], [x + run, y + rise + 1, out], 0.025);
  for (let i = 0; i <= 4; i++) m.b(M.iron, 0.04, 1, 0.04, x + run * i / 4, y + rise * i / 4, out, { bevel: 0 });
  m.box(M.iron, 1.6, 0.1, out, x + run + 0.8, y + rise, out / 2);
}
// A leaning slab, the kind of buttress that props up the last streets.
export function buttress(m, mat, x, y, z, yaw, h, w = 1.4, d = 2.5, lean = 0.12) {
  m.at(x, y, z, yaw, () => { m.ext(mat, [[-w / 2, -0.5], [w / 2, -0.5], [w * 0.35, h], [-w * 0.3, h * 0.94]], d, 0, 0, 0); m.b(mat, w * 1.3, 0.8, d * 1.2, 0, -0.2, 0); }, lean, 0);
}
// Wires strung between points.
export function wires(m, a, b, n = 3, sag = 0.8) { for (let i = 0; i < n; i++) m.cable(0x0c0c0c, [a[0] + i * 0.3, a[1] - i * 0.25, a[2]], [b[0] + i * 0.3, b[1] - i * 0.2, b[2] + i * 0.2], sag * (0.8 + i * 0.25), 0.015, 8); }
