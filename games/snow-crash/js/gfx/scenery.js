// Reusable pieces of the world, drawn into a Kit.
import * as THREE from './three.js';
import { sign, signColor, leafMat, LEAF_UV, STRIP, META } from './signs.js';

const PI = Math.PI;
export const NEON = [0xff2a6a, 0x20d0ff, 0xffa020, 0x9040ff, 0x30ff90, 0xff4020, 0x4060ff];

// ---------------------------------------------------------------- vegetation
function card(k, i, c, x, y, z, w, h, ry, tilt = 0, nrm) {
  k.custom.leaf = leafMat();
  const b = k.begin('leaf', x, z, c), uv = LEAF_UV(i), cs = Math.cos(ry), sn = Math.sin(ry), base = b.k;
  const P = [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]];
  for (let j = 0; j < 4; j++) {
    const [px, py] = P[j], ox = px * cs + Math.sin(tilt) * py * sn, oz = -px * sn + Math.sin(tilt) * py * cs, oy = py * Math.cos(tilt);
    const n = nrm ? nrm(ox, oy, oz) : [ox * 0.5, 0.8, oz * 0.5];
    k.vert(b, x + ox, y + oy, z + oz, n[0], n[1], n[2], uv[j * 2], uv[j * 2 + 1], k._c, j < 2 ? 0.6 : 1);
  }
  b.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
export function tree(k, R, x, z, s = 1, y = 0, tint = 0xffffff) {
  const h = 3 * s;
  k.cyl('bark', 0xbbbbbb, x, y, z, 0.28 * s, h * 1.3, { r2: 0.14 * s, n: 6, open: true });
  const cy = y + h + 1.6 * s, r = 2.4 * s, n = k.lo ? 5 : 9;
  for (let i = 0; i < n; i++) {
    const a = R() * 6.28, d = R() * r * 0.7, ox = Math.cos(a) * d, oz = Math.sin(a) * d, oy = R.range(-0.8, 1.2) * s, w = r * R.range(1.1, 1.6);
    card(k, 0, tint, x + ox, cy + oy - w / 2, z + oz, w, w, R() * PI, R.range(-0.4, 0.4), (px, py, pz) => [ox + px, oy + py - w / 2 + 1, oz + pz]);
  }
}
export function pine(k, R, x, z, s = 1, y = 0) {
  const h = 11 * s; k.cyl('bark', 0x999999, x, y, z, 0.3 * s, h * 0.8, { r2: 0.08 * s, n: 5, open: true });
  const n = k.lo ? 2 : 3, a0 = R() * 3;
  for (let i = 0; i < n; i++) card(k, 1, 0xddeedd, x, y + 1.2 * s, z, 5.5 * s, h, a0 + i * PI / n, 0, (px, py, pz) => [px, 1.5, pz]);
  if (!k.lo) for (let i = 0; i < 3; i++) k.cyl('matte', 0x1c3020, x, y + (2 + i * 2.6) * s, z, (1.9 - i * 0.5) * s, 3.4 * s, { r2: 0.05, n: 7, open: true });
}
export function palm(k, R, x, z, s = 1, y = 0) {
  const h = R.range(8, 13) * s, lx = R.range(-1, 1) * s, lz = R.range(-1, 1) * s; let p = [x, y, z];
  for (let i = 1; i <= 4; i++) { const t = i / 4, q = [x + lx * t * t * 1.5, y + h * t, z + lz * t * t * 1.5]; k.rod('bark', 0xc8b8a0, p, q, (0.26 - t * 0.1) * s, 6); p = q; }
  k.custom.leaf = leafMat();
  const n = k.lo ? 6 : 9;
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.28 + R(), L = 4 * s, up = R.range(0.2, 0.9), dx = Math.cos(a), dz = Math.sin(a);
    const b = k.begin('leaf', x, z, 0xffffff), uv = LEAF_UV(2), base = b.k;
    for (let j = 0; j <= 3; j++) {
      const t = j / 3, r = L * t, yy = p[1] + (up * t - 1.3 * t * t) * L * 0.6, w = 0.9 * s;
      for (const sd of [-1, 1]) k.vert(b, p[0] + dx * r - dz * w * sd, yy - 0.2 * s, p[2] + dz * r + dx * w * sd, dx * 0.3, 1, dz * 0.3, sd < 0 ? uv[0] : uv[2], uv[1] + (uv[5] - uv[1]) * t, k._c, 0.7 + t * 0.3);
      if (j) { const q = base + j * 2; b.i.push(q - 2, q - 1, q, q - 1, q + 1, q); }
    }
  }
}
export function bush(k, R, x, z, s = 1, y = 0, tint = 0xffffff, kind = 0) {
  for (let i = 0; i < 3; i++) card(k, kind, tint, x, y - 0.1, z, 1.8 * s, 1.5 * s, i * 1.05 + R(), 0);
}
export function tuft(k, R, x, z, s = 1, y = 0, tint = 0xffffff) { card(k, 3, tint, x, y, z, 1.4 * s, 1 * s, R() * 3); card(k, 3, tint, x, y, z, 1.4 * s, 1 * s, R() * 3 + 1.5); }
export function cactus(k, x, z, s = 1) {
  k.cyl('matte', 0x4a6a3a, x, 0, z, 0.3 * s, 3.2 * s, { r2: 0.24 * s }); k.ball('matte', 0x4a6a3a, x, 3.2 * s, z, 0.24 * s);
  for (const d of [-1, 1]) { k.rod('matte', 0x4a6a3a, [x, 1.4 * s + d * 0.3, z], [x + d * 0.8 * s, 1.5 * s + d * 0.3, z], 0.18 * s); k.cyl('matte', 0x4a6a3a, x + d * 0.8 * s, 1.4 * s + d * 0.3, z, 0.18 * s, 1.1 * s); }
}
let rockG;
export function rockGeo() {
  if (rockG) return rockG;
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + 0.22 * Math.sin(v.x * 3.1 + v.y * 1.7) * Math.sin(v.z * 2.9 + 1) + 0.1 * Math.sin(v.x * 7 + v.z * 6); v.multiplyScalar(n); v.y *= 0.75; p.setXYZ(i, v.x, v.y, v.z); }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  // weld for smooth normals
  const map = new Map(), pos = [], idx = [], uv = [];
  for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map(a => a.toFixed(3)).join(); if (!map.has(key)) { map.set(key, pos.length / 3); pos.push(p.getX(i), p.getY(i), p.getZ(i)); uv.push(p.getX(i) * 2 + p.getY(i), p.getZ(i) * 2 + p.getY(i)); } idx.push(map.get(key)); }
  const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); w.setIndex(idx); w.computeVertexNormals();
  // unwrap each face along its dominant axis so the stone keeps its grain all round
  const P = [], N = [], UV = [], nr = w.attributes.normal.array, at = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  for (let i = 0; i < idx.length; i += 3) {
    const T = [at(idx[i]), at(idx[i + 1]), at(idx[i + 2])], m = [0, 1, 2].map(j => Math.abs(T[0][j] + T[1][j] + T[2][j]));
    const ax = m[1] > m[0] * 1.2 && m[1] > m[2] * 1.2 ? 1 : m[0] > m[2] ? 0 : 2;
    T.forEach((q, j) => { P.push(...q); N.push(nr[idx[i + j] * 3], nr[idx[i + j] * 3 + 1], nr[idx[i + j] * 3 + 2]); UV.push(...(ax === 0 ? [q[2], -q[1]] : ax === 1 ? [q[0], q[2]] : [q[0], -q[1]])); });
  }
  rockG = new THREE.BufferGeometry(); rockG.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); rockG.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); rockG.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  return rockG;
}
export const rock = (k, R, x, y, z, s, c = 0xbbbbbb) => k.geo('rock', c, rockGeo(), x, y, z, { s, ry: R() * 6, uvk: s * 2, bend: [s * 0.9, s * 0.9] });

// ---------------------------------------------------------------- buildings. Front faces +z in local space.
const lit = (k, on = 1) => (k.night ? 2.2 * on : 0.9);
// Variation for added trim that leaves the set's own random stream alone.
const jit = (x, z, i = 0) => { const v = Math.sin(x * 12.9898 + z * 78.233 + i * 37.719) * 43758.5453; return v - Math.floor(v); };
export function shop(k, R, x, z, ry, id = R.pick(STRIP), o = {}) {
  const w = o.w || R.range(12, 20), d = o.d || R.range(10, 14), h = o.h || R.range(4.5, 6.5), acc = new THREE.Color(signColor(id));
  const wall = o.wall || R.pick(['stucco', 'stucco', 'brick', 'block', 'concrete']), wc = o.wc || (wall === 'brick' ? 0xffffff : R.pick([0xd8cfc0, 0xc0c8d0, 0xe0d0b0, 0xb0a8a0, 0xc8b0a0]));
  k.at(x, 0, z, ry, () => {
    k.box(wall, wc, 0, 0, -d / 2, w, h, d, { top: 'concrete', topC: 0x666666 });
    k.box('concrete', 0x888888, 0, h, -d / 2, w + 0.3, 0.4, d + 0.3);
    // storefront glazing
    const gw = w * 0.8;
    k.box('satin', 0x222428, 0, 0, 0.05, gw + 0.3, 3.1, 0.2);
    const panes = Math.floor(gw / 2.4);
    for (let i = 0; i < panes; i++) {
      const px = -gw / 2 + (i + 0.5) * gw / panes;
      if (k.night) { k.panel(1.3, i % 3 ? 0xffe2b8 : 0xcfe4ff, px, 0.5, 0.16, gw / panes - 0.15, 2.4); k.panel('satin', 0x302820, px, 0.5, 0.17, gw / panes - 0.15, 0.5 + ((i * 7) % 3) * 0.25); }
      else k.panel('glass', 0x8090a0, px, 0.5, 0.16, gw / panes - 0.15, 2.4);
    }
    k.box('satin', acc, 0, 3.2, 0.7, gw + 1, 0.25, 1.6, { skip: '' });
    if (!k.lo) { // mullions, sill, corner piers, cornice and a stepped parapet
      for (let i = 0; i <= panes; i++) k.box('satin', 0x2a2c30, -gw / 2 + i * gw / panes, 0.5, 0.2, 0.1, 2.45, 0.1, { skip: 'bt' });
      k.box('satin', 0x3a3c40, 0, 0.42, 0.2, gw + 0.4, 0.1, 0.2);
      for (const s of [-1, 1]) k.box('matte', 0x6a665e, s * (w / 2 - 0.3), 0, 0.1, 0.7, h, 0.3);
      k.box('matte', 0x77736c, 0, h - 0.25, 0.12, w + 0.2, 0.25, 0.3);
      const v = jit(x, z);
      if (v < 0.35) k.box('matte', 0x77736c, 0, h + 0.4, -0.2, w * 0.4, 1 + v * 3, 0.5);
      else if (v < 0.6) for (const s of [-1, 1]) k.box('matte', 0x77736c, s * (w / 2 - 0.4), h + 0.4, -0.3, 1, 1.2, 1);
    }
    if (k.night) k.box(3, acc, 0, 3.15, 1.5, gw + 1, 0.06, 0.06);
    const sw = Math.min(w * 0.7, 9);
    sign(k, id, 0, Math.max(3.6, h - 1.2), 0.25, sw, 0, { gain: lit(k) });
    if (!k.lo) { k.box('steel', 0x999999, w * 0.2, h + 0.4, -d / 2, 2, 1.2, 1.5); k.box('steel', 0x888888, -w * 0.25, h + 0.4, -d * 0.6, 1.4, 0.9, 1.4); }
    if (o.pole !== false && R() < (o.pole ? 1 : 0.55)) pole(k, id, w / 2 + 1.5, o.pz ?? 8, R.range(8, 13));
    if (k.night) k.light(0, 3, 4, acc.clone().lerp(new THREE.Color(0xffffff), 0.3), 16, 1.1, { haze: 0.6 });
  });
  return { w, d, h };
}
export function pole(k, id, x, z, h = 10, w = 6) {
  k.cyl('steel', 0x777777, x, 0, z, 0.25, h, { n: 8 });
  sign(k, id, x, h, z, w, PI / 2, { gain: lit(k, 1.2), back: 2 });
  if (k.night) k.light(x, 4, z, signColor(id), 14, 0.8, { real: false });
}
export function billboard(k, id, x, z, ry, w = 14, h = 7) {
  k.at(x, 0, z, ry, () => {
    for (const s of [-1, 1]) k.box('steel', 0x555555, s * w * 0.25, 0, -0.3, 0.5, h, 0.5);
    k.box('steel', 0x444444, 0, h - 0.3, 0.3, w, 0.15, 1.2, { skip: '' });
    sign(k, id, 0, h, 0, w, 0, { gain: lit(k, 0.6) });
    if (!k.lo) { // bracing, rail and floodlights
      const H = w * 0.375;
      k.rod('steel', 0x555555, [-w * 0.25, 1, -0.3], [w * 0.25, h - 0.5, -0.3], 0.1, 4); k.rod('steel', 0x555555, [w * 0.25, 1, -0.3], [-w * 0.25, h - 0.5, -0.3], 0.1, 4);
      k.rod('steel', 0x555555, [-w / 2, h + 0.7, 0.9], [w / 2, h + 0.7, 0.9], 0.04, 4);
      for (let i = 0; i <= 4; i++) { const px = -w / 2 + i * w / 4; k.rod('steel', 0x555555, [px, h - 0.2, 0.9], [px, h + 0.7, 0.9], 0.04, 4); if (i < 4) { k.rod('steel', 0x444444, [px + w / 8, h + H, 0], [px + w / 8, h + H + 0.6, 1.2], 0.05, 4); k.box('satin', 0x333333, px + w / 8, h + H + 0.5, 1.3, 0.6, 0.25, 0.3, { skip: '' }); } }
    }
  });
}
export function tower(k, R, x, z, w, d, h, ry = 0, style) {
  const st = style ?? R.int(0, 2), c = R.pick([0x9a948a, 0x7a8088, 0xb0a898, 0x60666e, 0x8a7a6a]);
  k.box('fac' + st, c, x, 0, z, w, h, d, { ry });
  if (h > 40 && !k.lo) { k.box('fac' + st, c, x, h, z, w * 0.6, h * 0.12, d * 0.6, { ry }); if (R() < 0.5) { k.cyl('steel', 0x666666, x, h * 1.12, z, 0.4, h * 0.15, { r2: 0.1, n: 5 }); k.box(6, 0xff2010, x, h * 1.27, z, 0.8, 0.8, 0.8); } }
  if (!k.lo) k.at(x, 0, z, ry, () => { // crown, plant floors and corner fins break the outline
    const v = jit(x, z, 1), t = Math.max(0.6, w * 0.03), rec = k.record; k.record = false;
    k.box('matte', 0x4a4c50, 0, h - t * 1.6, 0, w + t, t * 1.6 + 0.02, d + t, { skip: 't' });
    if (h > 40) {
      for (let y = h * 0.33; y < h - 10; y += h * 0.33) k.box('matte', 0x3e4044, 0, y, 0, w + t * 0.8, t * 2, d + t * 0.8, { skip: '' });
      if (v < 0.5) for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('matte', 0x55575c, sx * w / 2, 0, sz * d / 2, t * 1.5, h + t * 4, t * 1.5);
      else k.box('matte', 0x4a4c50, 0, h * 1.12, 0, w * 0.35, h * 0.06, d * 0.35, { taper: w * 0.1 });
    }
    k.record = rec;
  });
}
export function house(k, R, x, z, ry, o = {}) {
  const w = o.w || 11, d = o.d || 9, two = o.two ?? R() < 0.6, h = two ? 5.8 : 3.2, col = o.col || R.pick([0xa8c0d8, 0xe8e0c8, 0xc8d0b8, 0xe0c0b0, 0xf0f0f0, 0xd8c8a8]);
  const colonial = o.colonial;
  k.at(x, 0, z, ry, () => {
    k.box(colonial ? 'brick' : 'siding', colonial ? 0xffffff : col, 0, 0, 0, w, h, d, { skip: 'bt' });
    k.gable('roof', colonial ? 0x555a60 : R.pick([0x777777, 0x8a7060, 0x606870]), 0, h, 0, w, 2.6, d, colonial ? 'siding' : 'siding', colonial ? 0xffffff : col, 0.4);
    const win = (wx, wy) => {
      k.box('satin', 0xf0f0f0, wx, wy - 0.1, d / 2, 1.5, 1.7, 0.12);
      const on = k.night && R() < 0.55; k.panel(on ? 1.6 : 'glass', on ? 0xffc880 : 0x607080, wx, wy, d / 2 + 0.07, 1.25, 1.45);
      k.box('satin', 0xf0f0f0, wx, wy, d / 2 + 0.08, 0.06, 1.45, 0.03);
      if (!k.lo) for (const s of [-1, 1]) k.box('satin', colonial ? 0x1a2a20 : 0x404850, wx + s * 0.98, wy - 0.05, d / 2 + 0.03, 0.4, 1.6, 0.06);
    };
    for (const wx of [-w * 0.32, w * 0.32]) { win(wx, 1); if (two) win(wx, 3.8); }
    if (two) win(0, 3.8);
    k.box('satin', R.pick([0x802020, 0x203050, 0x202020]), 0, 0, d / 2 + 0.03, 1.1, 2.2, 0.1);
    if (k.night) { k.box(4, 0xffc080, 0.9, 2.1, d / 2 + 0.12, 0.15, 0.25, 0.15); if (R() < 0.5) k.light(0, 2.5, d / 2 + 2, 0xffb070, 8, 0.6, { real: false }); }
    if (colonial) { for (let i = 0; i < 4; i++) k.cyl('satin', 0xffffff, -3 + i * 2, 0, d / 2 + 2.2, 0.25, h, { n: 10 }); k.push(0, h, d / 2 + 1.2, PI / 2); k.gable('roof', 0x555a60, 0, 0, 0, 2.6, 1.8, 7.4, 'satin', 0xffffff, 0.1); k.pop(); k.box('concrete', 0xdddddd, 0, 0, d / 2 + 1.3, 7.6, 0.3, 2.6); }
    else {
      k.box('concrete', 0xaaaaaa, 0, 0, d / 2 + 0.8, 2.4, 0.25, 1.6);
      if (o.garage !== false) { k.box('siding', col, w / 2 + 2, 0, -0.5, 4, 3, d - 1, { skip: 'bt' }); k.gable('roof', 0x777777, w / 2 + 2, 3, -0.5, 4, 1.4, d - 1, 'siding', col); k.panel('satin', 0xdddddd, w / 2 + 2, 0, d / 2 - 0.98, 3.2, 2.3); k.floor('concrete', 0xaaaaaa, w / 2 + 2, 0.03, d / 2 + 4, 3.4, 10); }
    }
    if (!k.lo) { bush(k, R, -w * 0.32, d / 2 + 0.9, 0.9); bush(k, R, w * 0.32, d / 2 + 0.9, 0.9); k.box('brick', 0xffffff, -w * 0.3, h, -1.5, 0.9, 3, 0.9); }
    if (!k.lo) { // gutters, downpipe, ridge, chimney cap, sills and a door hood
      for (const s of [-1, 1]) k.box('satin', 0xd8d8d4, 0, h - 0.14, s * (d / 2 + 0.45), w + 0.8, 0.14, 0.14);
      k.box('satin', 0xd8d8d4, -w / 2 + 0.1, 0, d / 2 + 0.08, 0.1, h, 0.1);
      k.box('matte', 0x444444, 0, h + 2.55, 0, w + 0.85, 0.14, 0.3);
      k.box('matte', 0x555555, -w * 0.3, h + 3, -1.5, 1.1, 0.15, 1.1); k.cyl('matte', 0x7a4a3a, -w * 0.3, h + 3.15, -1.5, 0.15, 0.4, { n: 6 });
      for (const wx of [-w * 0.32, w * 0.32]) { k.box('satin', 0xe8e8e8, wx, 0.85, d / 2 + 0.1, 1.7, 0.08, 0.22); if (two) k.box('satin', 0xe8e8e8, wx, 3.65, d / 2 + 0.1, 1.7, 0.08, 0.22); }
      if (!colonial) { k.box('satin', 0xe8e8e8, 0, 2.45, d / 2 + 0.5, 2, 0.12, 1, { skip: '' }); for (const s of [-1, 1]) k.box('satin', 0xe8e8e8, s * 0.9, 0.25, d / 2 + 0.9, 0.1, 2.2, 0.1); }
      if (jit(x, z, 2) < 0.4) { k.cyl('metal', 0x888888, w * 0.25, h + 1.5, -1.8, 0.03, 3, { n: 4 }); for (let i = 0; i < 3; i++) k.box('metal', 0x888888, w * 0.25, h + 4 + i * 0.15, -1.8 + (i - 1) * 0.3, 1.2 - i * 0.3, 0.03, 0.03); }
    }
  });
}
export function warehouse(k, R, x, z, ry, w = 30, d = 20, h = 9, c) {
  k.at(x, 0, z, ry, () => {
    const col = c || R.pick([0x8a9098, 0x9a8a78, 0x70808a, 0xa0a098]);
    k.box('corrugated', col, 0, 0, -d / 2, w, h, d, { skip: 'bt' }); k.gable('corrugated', 0x777777, 0, h, -d / 2, w, 2.5, d, 'corrugated', col);
    if (!k.lo) { // framing, hoods over the doors and roof vents
      for (let i = -1; i <= 1; i += 2) { const dx = i * w * 0.22; k.box('satin', 0x55585c, dx, 5.1, 0.8, 6.4, 0.15, 1.6, { skip: '' }); for (const s of [-1, 1]) { k.box('satin', 0x4a4c50, dx + s * 2.65, 0, 0.12, 0.3, 5.1, 0.25); k.cyl('satin', 0xc8a020, dx + s * 3.1, 0, 0.8, 0.12, 1.1, { n: 6 }); } }
      for (let px = -w / 2; px <= w / 2 + 0.1; px += w / 6) if (Math.abs(Math.abs(px) - w * 0.22) > 3.5) k.box('satin', 0x55585c, px, 0, 0.1, 0.3, h, 0.2);
      for (let px = -w / 3; px <= w / 3 + 0.1; px += w / 3) { k.cyl('metal', 0x888888, px, h + 2.2, -d / 2, 0.5, 1.2, { n: 8 }); k.cyl('metal', 0x777777, px, h + 3.4, -d / 2, 0.8, 0.4, { r2: 0.1, n: 8 }); }
      k.box('satin', 0x55585c, 0, h - 0.2, 0.35, w + 0.6, 0.25, 0.25);
    }
    for (let i = -1; i <= 1; i += 2) { k.panel('shutter', 0xaaaaaa, i * w * 0.22, 0, 0.05, 5, 5); if (k.night) { k.box(5, 0xffb060, i * w * 0.22, 5.6, 0.3, 0.5, 0.2, 0.4); k.light(i * w * 0.22, 5, 3, 0xffa050, 14, 1); } }
  });
}
export function fence(k, x0, z0, x1, z1, h = 2.4, c = 0x777777) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 4));
  for (let i = 0; i <= n; i++) { const t = i / n; k.cyl('steel', c, x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, 0.05, h, { n: 5, open: true }); }
  for (const y of [h, h * 0.5, 0.15]) k.rod('steel', c, [x0, y, z0], [x1, y, z1], 0.025, 4);
  if (!k.lo) for (let i = 0; i < L / 0.5; i++) { const t = i * 0.5 / L; k.rod('steel', c, [x0 + (x1 - x0) * t, 0.1, z0 + (z1 - z0) * t], [x0 + (x1 - x0) * t, h, z0 + (z1 - z0) * t], 0.008, 3); }
}
export function streetlight(k, x, z, ry, c = 0xffb070, h = 9) {
  k.at(x, 0, z, ry, () => {
    k.cyl('steel', 0x666a70, 0, 0, 0, 0.13, h, { r2: 0.08, n: 6, open: true }); k.rod('steel', 0x666a70, [0, h - 0.2, 0], [0, h + 0.3, 2.6], 0.06, 4);
    k.box('steel', 0x555555, 0, h + 0.25, 2.9, 0.4, 0.15, 0.9, { skip: '' });
    if (!k.lo) k.cyl('steel', 0x55585c, 0, 0, 0, 0.22, 0.8, { r2: 0.16, n: 8 });
    if (k.night) { k.box(8, c, 0, h + 0.2, 2.9, 0.3, 0.05, 0.7, { skip: 't' }); k.light(0, h - 1, 3.2, c, 17, 1.3, { p: 60 }); k.glows?.push([k.world(0, h, 2.9), c]); }
  });
}
export function gate(k, x, z, ry, w, id, o = {}) {
  k.at(x, 0, z, ry, () => {
    const m = o.mat || 'brick', c = o.c || 0xffffff;
    for (const s of [-1, 1]) { k.box(m, c, s * (w / 2 + 1), 0, 0, 2, 6, 2); k.box('concrete', 0xcccccc, s * (w / 2 + 1), 6, 0, 2.4, 0.4, 2.4); k.box(m, c, s * (w / 2 + 12), 0, 0, 20, 3, 0.6); if (k.night) { k.ball(6, 0xffd090, s * (w / 2 + 1), 6.8, 0, 0.4); k.light(s * w / 2, 5, 2, 0xffc080, 16, 1.2); } }
    k.box('satin', 0x1a1a1a, 0, 5.2, 0, w + 1, 0.5, 0.5, { skip: '' });
    if (id) sign(k, id, 0, 5.7, 0, Math.min(10, w * 0.7), 0, { gain: lit(k, 0.7) });
    k.box('stucco', 0xdddddd, w / 2 + 4, 0, 4, 3, 3, 3); k.hip('roof', 0x666666, w / 2 + 4, 3, 4, 3.8, 1.2, 3.8); k.panel(k.night ? 1.5 : 'glass', k.night ? 0xffe0b0 : 0x556677, w / 2 + 2.48, 1.2, 4, 2, 1.2, -PI / 2);
    if (o.closed) for (let i = -w / 2; i <= w / 2; i += 0.4) k.box('metal', 0x222222, i, 0, 0, 0.06, 3.5, 0.06);
    else k.box('satin', 0xcc2222, -w / 4, 1, 1, w / 2, 0.1, 0.1, { skip: '' });
  });
}

// ---------------------------------------------------------------- Metaverse
export function metaTower(k, R, x, z, ry, s = 1) {
  const w = R.range(14, 30) * s, d = R.range(14, 30) * s, h = R.range(40, 220) * s, c = R.pick(NEON), kind = R.int(0, 4);
  k.at(x, 0, z, ry, () => {
    if (kind === 0) { k.cyl('gloss', 0x15151c, 0, 0, -d / 2, w / 2, h, { n: 20 }); for (let y = 8; y < h; y += R.range(8, 20)) k.cyl(4, c, 0, y, -d / 2, w / 2 + 0.15, 0.5, { n: 20, open: true }); }
    else if (kind === 1) { let y = 0, ww = w; while (y < h) { const hh = Math.min(h - y, R.range(20, 50)); k.box('fac3', c, 0, y, -d / 2, ww, hh, d * ww / w); k.box(4, c, 0, y + hh, -d / 2, ww + 0.3, 0.4, d * ww / w + 0.3); y += hh; ww *= 0.8; } }
    else if (kind === 2) { k.box('gloss', 0x101018, 0, 0, -d / 2, w, h, d, { taper: w * 0.3 }); for (const sx of [-1, 1]) k.rod(5, c, [sx * w / 2, 0, 0], [sx * w * 0.2, h, -w * 0.3], 0.25, 4); }
    else { k.box('fac3', c, 0, 0, -d / 2, w, h, d); for (const sx of [-1, 1]) k.box(4, c, sx * w / 2, 0, 0, 0.4, h, 0.4); k.box(4, c, 0, h, -d / 2, w + 0.4, 0.5, d + 0.4); }
    const n = k.lo ? 1 : R.int(1, 3);
    for (let i = 0; i < n; i++) { const sw = R.range(8, 16) * Math.min(1.3, s); sign(k, R.pick(META), R.range(-w / 4, w / 4), R.range(5, 40) + i * 12, 1.5 + (kind === 0 ? 0 : 0.5), sw, 0, { gain: 2.4, anim: true }); }
    if (R() < 0.5) sign(k, R.pick(META), w / 2, R.range(10, 30), 5, 9, PI / 2, { gain: 2.4, anim: true, back: 2 });
    k.box(3, c, 0, 0, 0.3, w, 0.15, 0.3);
    if (!k.lo && kind >= 3) { // fins and a spire
      const v = jit(x, z, 3); k.cyl('gloss', 0x15151c, 0, h, -d / 2, 1.5 * s, h * (0.15 + v * 0.2), { r2: 0.1, n: 6 }); k.ball(5, c, 0, h * (1.15 + v * 0.2), -d / 2, 1 * s, { n: 6 });
      for (let i = 1; i < 4; i++) { const y = h * i / 4.5; k.box('gloss', 0x15151c, (i % 2 ? 1 : -1) * (w / 2 + 2 * s), y, -d / 2, 4 * s, 1.5 * s, d * 0.5, { skip: '' }); k.box(3, c, (i % 2 ? 1 : -1) * (w / 2 + 4 * s), y, -d / 2, 0.3, 1.5 * s, d * 0.5); }
    }
    k.light(0, 4, 6, c, 26, 1.2);
  });
}
export function blackSun(k, x, z, ry = 0, s = 1) {
  k.at(x, 0, z, ry, () => {
    k.box('matte', 0x0c0c0e, 0, 0, 0, 44, 16, 44, { taper: 9 });
    k.ball('matte', 0x08080a, 0, 16, 0, 12, { half: true, n: 32 });
    k.box('gloss', 0x050505, 0, 0, 20, 7, 6, 6);
    k.panel(3, 0xffd8b0, 0, 0, 23.02, 3.2, 4.2);
    for (const sd of [-1, 1]) k.box(4, 0xff5020, sd * 3.6, 0, 23, 0.15, 6, 0.15);
    k.box(4, 0xff5020, 0, 6, 23, 7.3, 0.15, 0.15);
    k.light(0, 4, 27, 0xff8040, 24, 1.5, { p: 80 });
    // boundary line
    k.box(2, 0x8060ff, 0, 0.01, 34, 60, 0.02, 0.15);
  }, s);
}

// ---------------------------------------------------------------- interiors and small props
export function room(k, w, l, h, { wall = 'concrete', wc = 0xbbbbbb, floor = 'floor', fc = 0xaaaaaa, ceil = 'ceiling', cc = 0x999999, open = '', y = 0 } = {}) {
  k.floor(floor, fc, 0, y, 0, w, l);
  if (ceil) k.ceil(ceil, cc, 0, h, 0, w, l);
  const t = 0.3;
  if (!open.includes('n')) k.box(wall, wc, 0, 0, -l / 2 - t / 2, w + t * 2, h, t);
  if (!open.includes('s')) k.box(wall, wc, 0, 0, l / 2 + t / 2, w + t * 2, h, t);
  if (!open.includes('w')) k.box(wall, wc, -w / 2 - t / 2, 0, 0, t, h, l);
  if (!open.includes('e')) k.box(wall, wc, w / 2 + t / 2, 0, 0, t, h, l);
}
export function lampPanel(k, x, y, z, c = 0xfff0e0, { w = 1.2, d = 0.6, r = 9, i = 1, p = 14 } = {}) {
  k.box(4, c, x, y - 0.05, z, w, 0.05, d, { skip: 't' }); k.light(x, y - 0.6, z, c, r, i, { p });
}
export function shelf(k, R, x, z, ry, w = 2, h = 2.2, books = true) {
  k.at(x, 0, z, ry, () => {
    k.box('walnut', 0x886655, 0, 0, -0.18, w, h, 0.05); for (const s of [-1, 1]) k.box('walnut', 0x886655, s * w / 2, 0, 0, 0.05, h, 0.4);
    for (let y = 0.05; y < h; y += 0.42) {
      k.box('walnut', 0x886655, 0, y, 0, w, 0.04, 0.4, { skip: '' });
      if (books && y + 0.4 < h + 0.1) for (let bx = -w / 2 + 0.1; bx < w / 2 - 0.15;) { const bw = R.range(0.04, 0.12), bh = R.range(0.22, 0.34); if (R() < 0.9) k.box('matte', R.pick([0x6a2020, 0x203a5a, 0x2a4a2a, 0x8a7040, 0x40302a, 0xa09880]), bx + bw / 2, y + 0.04, 0, bw * 0.95, bh, 0.24, { sharp: true }); bx += bw + (k.lo ? 0.1 : 0.005); }
    }
  });
}
export function crateS(k, x, y, z, s = 1, ry = 0) { k.box('planks', 0xd8b890, x, y, z, s, s, s, { ry }); }
export function containerS(k, R, x, y, z, ry = 0, len = 6, c) {
  const col = c || R.pick([0x9a3a2a, 0x2a5a8a, 0x3a7a4a, 0xb87a2a, 0x7a7a80, 0x8a5a3a]);
  k.at(x, y, z, ry, () => { k.box('container', col, 0, 0, 0, 2.45, 2.6, len, { skip: y > 0 ? '' : 'b' }); if (!k.lo) for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('rust', 0x888888, sx * 1.2, 0, sz * (len / 2 - 0.03), 0.14, 2.62, 0.14); });
}
export function tableS(k, x, z, w = 1.4, d = 0.8, h = 0.76, m = 'wood', c = 0xffffff) {
  k.box(m, c, x, h - 0.05, z, w, 0.05, d, { skip: '' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(m, c, x + sx * (w / 2 - 0.08), 0, z + sz * (d / 2 - 0.08), 0.06, h - 0.05, 0.06);
}
export function counter(k, x, z, w, ry = 0, { m = 'panel', c = 0xffffff, top = 'marble', h = 1.1 } = {}) {
  k.at(x, 0, z, ry, () => { k.box(m, c, 0, 0, 0, w, h - 0.06, 0.7); k.box(top, 0xcccccc, 0, h - 0.06, 0.05, w + 0.1, 0.06, 0.9, { skip: '' }); });
}
export function bottles(k, R, x, y, z, w, ry = 0) {
  k.at(x, y, z, ry, () => { for (let r = 0; r < 3; r++) { k.box('glass', 0x888888, 0, r * 0.45, 0, w, 0.03, 0.3, { skip: '' }); for (let i = -w / 2 + 0.1; i < w / 2; i += k.lo ? 0.4 : 0.16) k.cyl(R() < 0.3 ? 1.2 : 'gloss', R.pick([0x40a060, 0xc08030, 0x8040a0, 0xa03020, 0x6080c0]), i, r * 0.45 + 0.03, 0, 0.04, R.range(0.22, 0.32), { n: 6, r2: 0.02 }); } });
}
