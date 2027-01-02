// The works on top of Radar Peak: whitewashed blocks, the antenna's apron, fences, power lines and stores.
import * as THREE from '../gfx/three.js';
import { tube, bundle, sign, guide, PI } from './redcoast_kit.js';
import { wallMark, floorMark } from '../gfx/marks.js';
import { rng } from '../util.js';

const at = (x, z, a, lx, lz) => [x + lx * Math.cos(a) + lz * Math.sin(a), z - lx * Math.sin(a) + lz * Math.cos(a)];
export const OLIVE = 0x4c5638, WHITEWASH = 0xd8d4c8;

// A window set into a wall, in the current frame of k, on the plane z = 0 facing +z.
function windowAt(k, R, x, y, w, h, lit, snow) {
  const on = R() < lit, f = 0x3e4a44;
  k.box('concrete', 0xa8a498, x, y - 0.1, 0.08, w + 0.24, 0.1, 0.2, { skip: 'k' });
  k.box('concrete', 0xb0aca0, x, y + h, 0.05, w + 0.3, 0.16, 0.12, { skip: 'k' });
  for (const s of [-1, 1]) k.box('concrete', 0xb8b4a8, x + s * (w / 2 + 0.05), y, 0.05, 0.1, h, 0.1, { skip: 'kbt' });
  if (on) {
    const c = R.pick([0xffb868, 0xffc888, 0xffa850, 0xe8e0b0]);
    k.panel(1.3, c, x, y, 0.015, w, h);
    // curtains and the shapes of things inside
    if (R() < 0.6) k.panel(0.45, 0x8a5a30, x - w * 0.36, y, 0.02, w * 0.28, h);
    if (R() < 0.5) k.panel(0.3, 0x40301c, x + w * R.range(-0.1, 0.25), y, 0.022, w * 0.3, h * R.range(0.25, 0.5));
  } else k.panel('glass', 0x1c2428, x, y, 0.015, w, h);
  const n = Math.max(2, Math.round(w / 0.55));
  for (let i = 0; i <= n; i++) k.box('satin', f, x - w / 2 + i * w / n, y, 0.04, 0.05, h, 0.05, { raw: true, skip: 'kbt' });
  for (const v of [0, 0.68, 1]) k.box('satin', f, x, y + v * h - 0.025, 0.04, w, 0.05, 0.05, { raw: true, skip: 'klr' });
  if (snow) k.box('matte', 0xdfe6ee, x, y, 0.1, w + 0.2, 0.04, 0.16, { raw: true });
}

// A flat-roofed block of the base. Front faces +z turned by a.
export function quarters(S, x, z, a, { w = 14, d = 7, floors = 1, fh = 3.4, lit = 0.5, c = WHITEWASH, snow = 0, solid = true, door = true, y = 0, seed = 1, slogan, sign: sg, back = true, chimney = true } = {}) {
  if (solid) S.solid(x, z, w, d, a);
  if (S.dry) return; const k = S.k, R = rng(seed * 31 + Math.round(x * 7 + z)), h = floors * fh + 0.5;
  k.at(x, y, z, a, () => {
    k.box('plaster', c, 0, -1.5, 0, w, h + 1.5, d, { top: 'concrete', topC: 0x555555, skip: 'b' });
    k.box('concrete', 0x77746c, 0, -1.5, 0, w + 0.16, 2.3, d + 0.16, { skip: 'b' });
    // parapet and string courses
    for (const s of [-1, 1]) { k.box('concrete', 0xa8a498, 0, h - 0.1, s * d / 2, w + 0.4, 0.55, 0.3, { skip: '' }); k.box('concrete', 0xa8a498, s * w / 2, h - 0.1, 0, 0.3, 0.55, d + 0.4, { skip: '' }); }
    for (let f = 1; f < floors; f++) k.box('concrete', 0xb0aca0, 0, f * fh + 0.3, 0, w + 0.14, 0.18, d + 0.14, { skip: 'tb' });
    if (snow) k.box('matte', 0xdfe6ee, 0, h, 0, w - 0.2, 0.18, d - 0.2);
    const n = Math.max(2, Math.floor(w / 3)), bay = w / n, mid = Math.floor(n / 2);
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) k.box('plaster', c, -w / 2 + i * bay, 0.8, s * d / 2, 0.4, h - 0.9, 0.16, { skip: 'bt' });
    for (const s of back ? [1, -1] : [1]) k.at(0, 0, s * d / 2, s > 0 ? 0 : PI, () => {
      for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
        const px = -w / 2 + (i + 0.5) * bay;
        if (!f && i === mid && door && s > 0) {
          k.box('concrete', 0x9a968c, px, -0.5, 0.7, 2.6, 0.8, 1.4); k.box('concrete', 0x9a968c, px, -0.5, 1.55, 2.6, 0.65, 0.3);
          k.box('satin', 0x4a5a48, px, 0.3, 0.03, 1.5, 2.2, 0.08, { skip: 'k' }); k.box('matte', 0x1a1a1a, px, 0.3, 0.075, 0.03, 2.2, 0.01);
          for (const q of [-0.37, 0.37]) k.panel(lit > 0.2 ? 1.1 : 'glass', lit > 0.2 ? 0xffc080 : 0x20282c, px + q, 1.6, 0.075, 0.45, 0.6);
          k.box('concrete', 0xa8a498, px, 2.75, 0.7, 2.8, 0.16, 1.4, { skip: 'k' });
          if (snow) k.box('matte', 0xdfe6ee, px, 2.91, 0.7, 2.7, 0.08, 1.3, { raw: true });
          if (lit > 0.1) { k.ball(4, 0xffc080, px, 2.66, 0.9, 0.09); k.light(px, 2.3, 1.6, 0xffb870, 7, 0.8, { p: 10, real: false }); }
          continue;
        }
        windowAt(k, R, px, f * fh + 1.3, Math.min(1.7, bay - 1), 1.6, lit, snow);
        if (!k.lo && R() < 0.35) wallMark(k, 'leak', px, f * fh + 0.75, 0.01, 1.6, 1.1, 0, 0.6);
      }
    });
    for (const s of [-1, 1]) k.at(s * w / 2, 0, 0, s * PI / 2, () => { for (let f = 0; f < floors; f++) windowAt(k, R, 0, f * fh + 1.3, 1.3, 1.5, lit, snow); });
    // downpipes, stove flue, roof vents
    for (const s of [-1, 1]) k.rod('metal', 0x5a5c58, [s * (w / 2 - 0.3), 0, d / 2 + 0.14], [s * (w / 2 - 0.3), h, d / 2 + 0.14], 0.06, 6);
    if (chimney) { k.box('brick', 0xb0a098, w * 0.28, h, -d * 0.2, 0.8, 2.2, 0.8); k.box('concrete', 0x888888, w * 0.28, h + 2.2, -d * 0.2, 1, 0.15, 1); }
    k.box('plaster', c, -w * 0.25, h, -d * 0.1, 2.4, 2.3, 2.6); k.box('concrete', 0x999999, -w * 0.25, h + 2.3, -d * 0.1, 2.7, 0.15, 2.9);
    k.rod('metal', 0x444444, [w * 0.05, h, -1], [w * 0.05, h + 5, -1], 0.04, 5);
    if (!k.lo) for (let i = 0; i < 4; i++) k.rod('metal', 0x666666, [w * 0.05 - 0.6 + i * 0.08, h + 4.4, -1.6 + i * 0.4], [w * 0.05 + 0.6 - i * 0.08, h + 4.4, -1.6 + i * 0.4], 0.015, 3);
  });
  const mid = (Math.floor(Math.max(2, Math.floor(w / 3)) / 2) + 0.5) * (w / Math.max(2, Math.floor(w / 3))) - w / 2;
  if (sg) { const [px, pz] = at(x, z, a, mid + 1.9, d / 2 + 0.1); sign(S, sg, px, y + 1.9, pz, 1.1, a); }
  if (slogan) { const [px, pz] = at(x, z, a, 0, d / 2 + 0.17); sign(S, slogan, px, y + h + 0.95, pz, Math.min(w * 0.8, 9), a, { frame: 0x3a2a20, depth: 0.08 }); for (const s of [-3, 0, 3]) { const [qx, qz] = at(x, z, a, s, d / 2 + 0.1); k.box('metal', 0x333333, qx, y + h, qz, 0.08, 1, 0.08); } }
  return { flue: at(x, z, a, w * 0.28, -d * 0.2), top: y + h };
}

// The main control building: a heavy two-storey block with a glazed observation floor and blast walls.
export function controlBlock(S, x, z, a, { w = 14, d = 9, lit = 1, snow = 0, solid = true, label = 'p_tx', doorX = 0 } = {}) {
  if (solid) S.solid(x, z, w, d, a);
  S.need.add('rcyagi');
  if (S.dry) return; const k = S.k, R = rng(77), c = 0xcfcabd, h1 = 4.2, h2 = 3.4;
  k.at(x, 0, z, a, () => {
    k.box('concrete', 0x8e8a80, 0, -2, 0, w, h1 + 2, d, { skip: 'b' });
    k.box('concrete', 0x6e6a62, 0, -2, 0, w + 0.5, 2.7, d + 0.5, { skip: 'b' });
    // buttresses
    const n = 5; for (let i = 0; i <= n; i++) { const px = -w / 2 + i * w / n; if (Math.abs(px - doorX) < 1.6) continue; for (const s of [-1, 1]) k.box('concrete', 0x86827a, px, -1, s * (d / 2 + 0.3), 0.6, h1 + 1, 0.9, { taper: 0.05, taperZ: 0.4 }); }
    k.box('concrete', 0x9a968c, 0, h1, 0, w + 0.8, 0.45, d + 0.8, { skip: '' });
    // slit windows
    for (let i = 0; i < n; i++) { const px = -w / 2 + (i + 0.5) * w / n; if (Math.abs(px - doorX) < 1.8) continue; for (const s of [1, -1]) k.at(px, 0, s * d / 2, s > 0 ? 0 : PI, () => { k.box('matte', 0x151515, 0, 2.3, 0.01, 1.9, 0.8, 0.04); k.panel(lit ? 1.2 : 'glass', lit ? (i % 2 ? 0xffc080 : 0xb8e0c0) : 0x202428, 0, 2.4, 0.035, 1.7, 0.6); for (let j = -2; j <= 2; j++) k.box('metal', 0x333333, j * 0.34, 2.35, 0.07, 0.04, 0.7, 0.04, { raw: true }); k.box('concrete', 0x9a968c, 0, 3.1, 0.2, 2.2, 0.15, 0.4, { skip: 'k' }); }); }
    // entrance
    k.at(doorX, 0, d / 2, 0, () => {
      k.box('concrete', 0x9a968c, 0, -0.5, 1, 4.4, 0.62, 2); k.box('concrete', 0xa09c90, 0, 3.3, 1.1, 4.6, 0.4, 2.2, { skip: 'k' });
      for (const s of [-1, 1]) k.box('concrete', 0x8e8a80, s * 2, 0, 1.9, 0.4, 3.3, 0.4);
      k.box('satin', 0x3c4a40, 0, 0.1, 0.05, 2, 2.5, 0.12, { skip: 'k' }); k.box('matte', 0x111111, 0, 0.1, 0.115, 0.04, 2.5, 0.01);
      for (const s of [-1, 1]) { for (const yy of [0.5, 1.3, 2.1]) k.box('satin', 0x34423a, s * 0.5, yy, 0.12, 0.7, 0.08, 0.04, { raw: true }); k.box('metal', 0x999999, s * 0.12, 1.1, 0.15, 0.04, 0.3, 0.05); }
      if (lit) { k.box(4, 0xffd0a0, 0, 3.22, 1.2, 0.8, 0.08, 0.3, { skip: 't' }); k.ball(5, 0xff2010, 1.5, 2.9, 0.15, 0.13); }
      if (snow) k.box('matte', 0xdfe6ee, 0, 3.7, 1.1, 4.5, 0.1, 2.1, { raw: true });
    });
    // upper floor, set back, with a band of glass
    const W2 = w - 3, D2 = d - 2.5, y2 = h1 + 0.45;
    k.box('plaster', c, 0, y2, -0.5, W2, 1.1, D2); k.box('plaster', c, 0, y2 + 2.7, -0.5, W2, 0.7, D2, { skip: '' });
    k.box('matte', 0x1a1814, 0, y2 + 1.1, -0.5, W2 - 0.5, 1.6, D2 - 0.5, { skip: 'tb' });
    for (const [fx, fz, fa, L] of [[0, -0.5 + D2 / 2, 0, W2], [0, -0.5 - D2 / 2, PI, W2], [W2 / 2, -0.5, PI / 2, D2], [-W2 / 2, -0.5, -PI / 2, D2]]) k.at(fx, y2, fz, fa, () => {
      const m = Math.round(L / 1.4), bw = L / m;
      for (let i = 0; i < m; i++) { const px = -L / 2 + (i + 0.5) * bw, on = R() < lit * 0.85; k.panel(on ? 1.25 : 'glass', on ? R.pick([0xffc888, 0xffd8a0, 0xc8e8c8]) : 0x1c2428, px, 1.1, -0.12, bw, 1.6); if (on && R() < 0.7) k.panel(0.25, 0x302418, px + R.range(-0.2, 0.2), 1.1, -0.11, bw * 0.6, R.range(0.3, 0.7)); k.box('satin', 0x3a403c, px - bw / 2, 1.1, -0.08, 0.08, 1.6, 0.1, { raw: true }); }
      k.box('satin', 0x3a403c, 0, 2.2, -0.08, L, 0.06, 0.1, { raw: true, skip: '' });
    });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('plaster', c, sx * W2 / 2, y2, -0.5 + sz * D2 / 2, 0.4, h2, 0.4);
    k.box('concrete', 0xa09c90, 0, y2 + h2, -0.5, W2 + 1.4, 0.35, D2 + 1.4, { skip: '' });
    if (snow) { k.box('matte', 0xdfe6ee, 0, y2 + h2 + 0.35, -0.5, W2 + 1.2, 0.12, D2 + 1.2); k.box('matte', 0xdfe6ee, 0, y2, 0, w + 0.6, 0.08, d + 0.6); }
    // railing round the terrace
    for (let i = 0; i <= 14; i++) k.box('metal', 0x444444, -w / 2 + i * w / 14, y2, d / 2 + 0.3, 0.05, 1, 0.05, { raw: true });
    for (const yy of [0.5, 1]) k.rod('metal', 0x555555, [-w / 2, y2 + yy, d / 2 + 0.3], [w / 2, y2 + yy, d / 2 + 0.3], 0.03, 5);
    // roof plant
    const top = y2 + h2 + 0.35;
    k.box('concrete', 0x8a867e, -W2 * 0.25, top, -1, 3, 1.8, 2.5); k.cyl('steel', 0x8a8c88, W2 * 0.25, top + 0.8, -1.5, 1.1, 2.2, { n: 14 }); k.cyl('steel', 0x777777, W2 * 0.25, top + 3, -1.5, 1.15, 0.5, { r2: 0.1, n: 14 });
    for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.rod('metal', 0x444444, [W2 * 0.25 + i * 0.8, top, -1.5 + j * 0.8], [W2 * 0.25 + i * 0.8, top + 1, -1.5 + j * 0.8], 0.06, 4);
    // external stair on the east side
    for (let i = 0; i < 16; i++) k.box('metal', 0x4a4c4a, w / 2 + 0.9, 0.25 + i * 0.28, d / 2 - 1 - i * 0.3, 1.1, 0.05, 0.32, { raw: true, skip: '' });
    for (const s of [0.35, 1.45]) { k.rod('metal', 0x3a3a3a, [w / 2 + s, 0, d / 2 - 0.8], [w / 2 + s, 4.6, d / 2 - 5.8], 0.06, 4); k.rod('metal', 0x555555, [w / 2 + s, 1, d / 2 - 0.8], [w / 2 + s, 5.6, d / 2 - 5.8], 0.025, 4); }
    if (!k.lo) for (let i = 0; i < 6; i++) wallMark(k, 'leak', R.range(-w / 2 + 1, w / 2 - 1), 3.4, d / 2 + 0.01, 1.5, 1.6, 0, 0.5);
  });
  const [px, pz] = at(x, z, a, doorX, d / 2 + 2.21); sign(S, label, px, 3.5, pz, 2.6, a, { h: 0.62, frame: 0x2a2a2a, depth: 0.05 });
  const [lx, lz] = at(x, z, a, doorX, d / 2 + 1.6); if (lit) S.light(lx, 2.9, lz, 0xffc890, 10, 1, { p: 22 });
  const [rx, rz] = at(x, z, a, 0, -1); S.prop('rcyagi', rx, rz, a + 0.5, undefined, { y: h1 + 0.45 + h2 + 0.35, solid: false, s: 0.8 });
}

// Concrete apron, ring rail and feeder bridge under the great antenna.
export function apron(S, x, z, s, { to, snow = 0, lit = true } = {}) {
  if (S.dry) return; const k = S.k, r = 10 * s;
  k.cyl('concrete', 0x8a877f, x, -3, z, r * 1.55, 3.25, { n: 40, r2: r * 1.5 });
  k.cyl('concrete', 0x77746c, x, 0.25, z, r * 1.12, 0.5, { n: 40 });
  for (const q of [1.25, 1.38]) { const g = new THREE.TorusGeometry(r * q, 0.09, 4, 64).rotateX(PI / 2); k.geo('metal', 0x555555, g, x, 0.32, z); }
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * PI * 2, c = Math.cos(a), n = Math.sin(a);
    k.box('concrete', 0x7c7970, x + c * r * 1.02, 0.2, z + n * r * 1.02, 1.2, 2.2 * s * 0.8, 0.7, { ry: -a, taper: 0.3 });
    if (i % 3 === 0) { k.box('satin', OLIVE, x + c * r * 1.44, 0.25, z + n * r * 1.44, 0.9, 1.3, 0.6, { ry: -a + PI / 2 }); if (lit) k.box(4, 0xffb060, x + c * r * 1.44, 1.6, z + n * r * 1.44, 0.25, 0.12, 0.25, { skip: '' }); }
  }
  if (snow) for (let i = 0; i < 10; i++) { const a = i * 2.4; k.ball('matte', 0xd8e0ea, x + Math.cos(a) * r * 1.5, 0, z + Math.sin(a) * r * 1.5, 2.5, { sy: 0.18, sx: 1.6, ry: -a }); }
  // stair tower against the pedestal
  const tx = x - r * 0.62, tz = z + r * 0.25, th = 20 * s * 0.42;
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.rod('metal', 0x5a5e60, [tx + i * 1.2, 0, tz + j * 1.2], [tx + i * 1.2, th, tz + j * 1.2], 0.1, 5);
  for (let y = 0, f = 0; y < th - 2; y += 3, f++) {
    k.box('plate', 0x777777, tx, y + 3, tz, 2.6, 0.1, 2.6, { skip: '', raw: true });
    k.rod('metal', 0x5a5e60, [tx - 1.2, y, tz + 1.2], [tx + 1.2, y + 3, tz + 1.2], 0.05, 4); k.rod('metal', 0x5a5e60, [tx - 1.2, y + 3, tz - 1.2], [tx - 1.2, y, tz + 1.2], 0.05, 4);
    k.box('metal', 0x444444, tx, y + 1.5, tz + (f % 2 ? 0.5 : -0.5), 3.6, 0.08, 0.8, { rz: f % 2 ? 0.9 : -0.9, raw: true, skip: '' });
  }
  k.box('plate', 0x777777, (tx + x) / 2, th, tz, x - tx, 0.15, 1.6, { skip: '' });
  if (lit) for (let i = 0; i < 4; i++) { const a = 0.6 + i * 1.57; S.light(x + Math.cos(a) * r * 1.5, 3, z + Math.sin(a) * r * 1.5, 0xffc890, 22, 0.7, { p: 60, real: false }); }
  if (to) gantry(S, [x + (to[0] - x) * 0.3, z + (to[1] - z) * 0.3], to, 5);
}
// A truss bridge carrying waveguides and feeders between two points.
export function gantry(S, [x0, z0], [x1, z1], y = 5) {
  if (S.dry) return; const k = S.k, L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0), n = Math.max(1, Math.round(L / 1.5)), st = L / n;
  k.at(x0, 0, z0, a, () => {
    for (const s of [-0.7, 0.7]) {
      for (const h of [0, 1.1]) k.box('metal', 0x6a6e70, L / 2, y + h, s, L, 0.1, 0.1, { raw: true, skip: '' });
      if (!k.lo) for (let i = 0; i < n; i++) k.rod('metal', 0x6a6e70, [i * st, y + (i % 2 ? 1.1 : 0), s], [(i + 1) * st, y + (i % 2 ? 0 : 1.1), s], 0.035, 4);
    }
    for (const s of [-0.3, 0.3]) { k.box('metal', 0xa88a58, L / 2, y + 0.25, s, L, 0.2, 0.36, { skip: '' }); if (!k.lo) for (let i = 0; i < n; i++) k.box('metal', 0x80683c, i * st, y + 0.2, s, 0.06, 0.3, 0.46, { raw: true, skip: '' }); }
    for (let i = 0; i < 4; i++) k.rod('matte', 0x151515, [0, y + 0.7 + (i % 2) * 0.1, -0.5 + i * 0.33], [L, y + 0.7 + (i % 2) * 0.1, -0.5 + i * 0.33], 0.06, 5);
    for (let t = 0; t <= L + 0.1; t += L / Math.max(1, Math.round(L / 9))) { for (const s of [-0.7, 0.7]) { k.box('metal', 0x5a5e60, t, 0, s, 0.22, y, 0.22); k.box('concrete', 0x888888, t, -0.5, s, 0.7, 0.9, 0.7); } k.rod('metal', 0x5a5e60, [t, 0.5, -0.7], [t, y, 0.7], 0.04, 4); k.rod('metal', 0x5a5e60, [t, 0.5, 0.7], [t, y, -0.7], 0.04, 4); }
  });
}

// Perimeter fence of the period: concrete posts, barbed wire and a boarded lower half near the gate.
export function wireFence(S, x0, z0, x1, z1, { solid = true, g = () => 0, boards = false } = {}) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 3)), a = Math.atan2(-(z1 - z0), x1 - x0);
  if (solid) S.solid((x0 + x1) / 2, (z0 + z1) / 2, L, 0.3, a);
  if (S.dry) return; const k = S.k, P = i => { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; return [x, g(x, z), z]; };
  const ox = Math.sin(a) * 0.45, oz = Math.cos(a) * 0.45;
  for (let i = 0; i <= n; i++) {
    const [x, y, z] = P(i); k.box('concrete', 0x9a978e, x, y - 0.3, z, 0.16, 2.9, 0.16, { ry: a });
    k.rod('metal', 0x444444, [x, y + 2.55, z], [x + ox, y + 3, z + oz], 0.03, 4);
    if (i === n) break; const [X, Y, Z] = P(i + 1);
    const wires = k.lo ? 5 : 11;
    for (let w = 0; w < wires; w++) { const h = 0.25 + w * 2.3 / wires; k.rod('metal', 0x3a3a3a, [x, y + h, z], [X, Y + h, Z], 0.012, 3); }
    for (const f of [0.5, 1]) k.rod('metal', 0x3a3a3a, [x + ox * f, y + 2.55 + 0.45 * f, z + oz * f], [X + ox * f, Y + 2.55 + 0.45 * f, Z + oz * f], 0.012, 3);
    if (!k.lo) { k.rod('metal', 0x3a3a3a, [x, y + 0.2, z], [X, Y + 2.5, Z], 0.01, 3); k.rod('metal', 0x3a3a3a, [x, y + 2.5, z], [X, Y + 0.2, Z], 0.01, 3); }
    k.box('concrete', 0x807c74, (x + X) / 2, Math.min(y, Y) - 0.4, (z + Z) / 2, L / n, 0.4 + Math.abs(y - Y) + (boards ? 1.1 : 0.25), 0.14, { ry: a });
  }
}
// The gate of the base, opening along z at (x,z).
export function gateway(S, x, z, { snow = 0 } = {}) {
  for (const s of [-1, 1]) S.solid(x + s * 3.4, z, 1.3, 1.3);
  if (S.dry) return; const k = S.k;
  for (const s of [-1, 1]) {
    const px = x + s * 3.4;
    k.box('concrete', 0xb4b0a4, px, -0.5, z, 1.2, 5.6, 1.2); k.box('concrete', 0x807c74, px, -0.5, z, 1.5, 1.4, 1.5); k.box('concrete', 0xc0bcb0, px, 5.1, z, 1.5, 0.3, 1.5); k.box('concrete', 0xa8a498, px, 5.4, z, 1.0, 0.3, 1.0);
    k.cyl('metal', 0x333333, px, 5.7, z, 0.06, 0.4); k.ball(5, 0xff2a18, px, 6.25, z, 0.22);
    k.panel('satin', 0x8a1a14, px, 1.3, z + 0.61, 0.7, 2.6);
    // leaves of the gate stand open
    k.at(x + s * 2.75, 0, z - 0.2, s * 1.35, () => {
      const L = 2.7 * -s;
      for (const h of [0.15, 1.2, 2.3]) k.box('satin', 0x3c4a3a, L / 2, h, 0, 2.7, 0.08, 0.08, { skip: '' });
      k.box('satin', 0x3c4a3a, L / 2, 0.2, 0, 2.7, 1, 0.03);
      for (let i = 0; i <= 12; i++) k.box('satin', 0x3c4a3a, L * i / 12, 0.15, 0, 0.04, 2.4, 0.04, { raw: true });
    });
    if (snow) k.box('matte', 0xdfe6ee, px, 5.7, z, 0.95, 0.08, 0.95, { raw: true });
  }
  k.box('concrete', 0xa8a498, x, 4.0, z, 6, 1.25, 0.5, { skip: '' });
  sign(S, 'gate', x, 4.62, z + 0.26, 5.6, 0, { h: 1.05 });
  for (const s of [-1.8, 0, 1.8]) { k.rod('metal', 0x333333, [x + s, 5.25, z], [x + s, 5.6, z + 0.8], 0.025, 4); k.box(4, 0xffd8a0, x + s, 5.5, z + 0.8, 0.3, 0.08, 0.2, { skip: '' }); }
  S.light(x, 4.6, z + 2.2, 0xffc890, 11, 1, { p: 26 });
}
// Five-pointed star in relief.
export function redStar(k, x, y, z, r, a = 0, mat = 'satin', c = 0xb01810) {
  if (k.dry) return; const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const t = i / 10 * PI * 2, q = i % 2 ? r * 0.4 : r; sh[i ? 'lineTo' : 'moveTo'](Math.sin(t) * q, Math.cos(t) * q); }
  k.geo(mat, c, new THREE.ExtrudeGeometry(sh, { depth: r * 0.15, bevelEnabled: true, bevelSize: r * 0.05, bevelThickness: r * 0.08, bevelSegments: 1 }), x, y, z, { ry: a });
}
// A line of power poles with sagging conductors.
export function powerLine(S, pts, g = () => 0) {
  S.need.add('rcpole');
  if (S.dry) return; const k = S.k; let prev = null;
  pts.forEach(([x, z], i) => {
    const [nx, nz] = pts[Math.min(pts.length - 1, i + 1)], [px, pz] = pts[Math.max(0, i - 1)], a = Math.atan2(nx - px, nz - pz), y = g(x, z);
    S.prop('rcpole', x, z, a, undefined, { y, solid: false });
    const cur = [[-1.08, 8.6], [-0.6, 8.6], [0.6, 8.6], [1.08, 8.6], [-0.8, 7.7], [0.8, 7.7]].map(([o, h]) => { const [X, Z] = at(x, z, a, o, 0.14); return [X, y + h, Z]; });
    if (prev) cur.forEach((p, j) => { if (!k.lo || j % 2) tube(k, 'matte', 0x151515, [prev[j], p], 0.022, { sag: 0.9, n: 3, seg: 8 }); });
    prev = cur;
  });
}
export function yardLamp(S, x, z, a, { on = true, p = 40, r = 14, y = 0 } = {}) {
  S.prop('rcpostlamp', x, z, a, undefined, { y, solid: false, glow: on ? 1.6 : 0 }); S.solid(x, z, 0.4, 0.4);
  if (on) S.light(x + Math.sin(a) * 1.2, y + 5.4, z + Math.cos(a) * 1.2, 0xffc080, r, 1.2, { p });
}
// Kerbed concrete hardstanding broken into bays.
export function hardstand(S, x, z, w, d, { c = 0x8c8a84, mat = 'hangar', kerb = true, seed = 1 } = {}) {
  if (S.dry) return; const k = S.k, R = rng(seed);
  k.floor(mat, c, x, 0.03, z, w, d);
  if (kerb) for (const s of [-1, 1]) { k.box('concrete', 0xa09c92, x, -0.2, z + s * d / 2, w + 0.3, 0.36, 0.25); k.box('concrete', 0xa09c92, x + s * w / 2, -0.2, z, 0.25, 0.36, d); }
  if (!k.lo) for (let i = 0; i < w * d / 40; i++) floorMark(k, R.pick(['crack', 'oil', 'crack2', 'dirt', 'tyre']), x + R.range(-0.45, 0.45) * w, 0.035, z + R.range(-0.45, 0.45) * d, R.range(2, 4), R.range(2, 4), R() * 6, 0.6);
}
// Drums, crates and trunks left where they were unloaded.
export function stores(S, x, z, a = 0, seed = 1) {
  const R = rng(seed), P = (n, lx, lz, r = 0, c, o) => { const [X, Z] = at(x, z, a, lx, lz); return S.prop(n, X, Z, a + r, c, o); };
  P('rctrunks', 0, 0, R.range(-0.2, 0.2));
  for (let i = 0; i < 5; i++) P('barrel', 1.8 + (i % 3) * 0.66, -0.6 + Math.floor(i / 3) * 0.68 + (i % 2) * 0.1, R() * 6, R.pick([0x4a5238, 0x4a5238, 0x6a3a2a, 0x3a4a5a]));
  P('crate', -1.9, -0.3, 0.2); P('crate', -1.9, -0.3, 0.6, undefined, { y: 1, s: 0.7, solid: false });
}
// Paved footpath of separate slabs following a curve.
export function slabPath(S, pts, w = 2, g = () => 0, { c = 0x9a968c, mat = 'concrete', seed = 2, gap = 0.06, len = 1.2 } = {}) {
  if (S.dry) return; const R = rng(seed), curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1]))), n = Math.floor(curve.getLength() / len), col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt((i + 0.5) / n), t = curve.getTangentAt((i + 0.5) / n), a = Math.atan2(t.x, t.z);
    for (const s of [-0.5, 0.5]) { const x = p.x + t.z * w * s * 0.5, z = p.z - t.x * w * s * 0.5; col.set(c).multiplyScalar(R.range(0.8, 1.1)); S.k.box(mat, col.getHex(), x, g(x, z) - 0.15, z, w / 2 - gap, 0.19 + R() * 0.015, len - gap, { ry: a + R.range(-0.01, 0.01) }); }
  }
}
export { bundle, guide, at };
