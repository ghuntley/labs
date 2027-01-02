// Scenery helpers for the outdoor sets: planting, ground cover, loose stones and timber.
import * as THREE from '../gfx/three.js';
import { plant, sprig, frond, meadow, woodOf, leafOf, CELL, SPECIES, WIND } from '../gfx/exteriors_flora.js';
import { land, range, Path, form, softForm, flowAt, fbm, vn } from '../gfx/exteriors_land.js';
import { defer, skin, built, adopt } from '../gfx/exteriors_assets.js';
import { Soup, tube } from '../gfx/exteriors_mesh.js';
import { rng, smooth, clamp, lerp } from '../util.js';
import { BOUNDS } from '../gfx/modelindex.js';

export { plant, sprig, frond, meadow, woodOf, leafOf, CELL, SPECIES, land, range, Path, form, softForm, flowAt, fbm, vn, defer, skin, built, adopt, Soup, tube, rng, smooth, clamp, lerp };

// Distance from (x,z) to the walkable area.
export function away(S, x, z) {
  let d = Infinity;
  for (const q of S.L.zones) d = Math.min(d, Math.hypot(Math.max(q.x0 - x, 0, x - q.x1), Math.max(q.z0 - z, 0, z - q.z1)));
  return d;
}
export const later = (S, f, order = 2) => defer(S.k, f, order);

// Is (x,z) clear of marks, people, props and cameras?
export function clearance(S, { marks = 1.2, props = 0.3, cams = 1.5 } = {}) {
  const C = [];
  for (const q of Object.values(S.L.spots)) if (!q.frame && !q.far) C.push([q.x, q.z, marks]);
  for (const e of S.L.extras) C.push([e.x, e.z, marks * 0.8]);
  for (const c of Object.values(S.L.cams)) if (c.p[1] - S.L.ground(c.p[0], c.p[2]) < 4) C.push([c.p[0], c.p[2], cams]);
  for (const p of S.props) { const b = BOUNDS[p.name]; if (!b || p.live) continue; const r = Math.max(b[3] - b[0], b[5] - b[2]) * p.s * 0.45; if (r < 12) C.push([p.x, p.z, r + props]); }
  for (const s of S.L.solids) C.push([s.x, s.z, Math.min(s.hw, s.hd) + props]);
  return (x, z, r = 0) => { for (const c of C) if (Math.abs(c[0] - x) < c[2] + r && Math.abs(c[1] - z) < c[2] + r && Math.hypot(c[0] - x, c[1] - z) < c[2] + r) return false; return true; };
}

/* Stands of trees. pick(R, x, z) names a species or null. Detail falls off with distance from the walkable area. */
export function stand(S, n, box, pick, { s = [0.85, 1.2], seed = 1, near = 14, mid = 45, far = 110, cap = 36, gap = 0, turn, tint, ground, from, sink = 0.15 } = {}) {
  if (S.dry) return;
  later(S, () => {
    const R = rng(seed), g = ground || S.land?.h || (() => 0), L = [], k = S.k;
    const dist = from ? (x, z) => Math.hypot(x - from[0], z - from[1]) : (x, z) => away(S, x, z);
    const cells = new Map();
    for (let i = 0; i < n; i++) {
      const x = R.range(box[0], box[2]), z = R.range(box[1], box[3]), sp = pick(R, x, z), sc = R.range(s[0], s[1]);
      if (!sp) continue;
      if (gap) { const key = Math.floor(x / gap) + ',' + Math.floor(z / gap); if (cells.has(key)) continue; cells.set(key, 1); }
      L.push({ x, z, sp, sc, d: dist(x, z), i });
    }
    L.sort((a, b) => a.d - b.d);
    const c0 = k.lo ? cap / 2 : cap;
    L.forEach((t, j) => {
      if (k.lo && j > c0 * 3 && t.i % 2) return;
      const T = rng(seed * 1000 + t.i), lod = t.d < near && j < c0 ? 0 : t.d < mid && j < c0 * 4 ? 1 : t.d < far && j < c0 * 9 ? 2 : 3;
      const y = g(t.x, t.z);
      plant(k, t.sp, t.x, y - sink * t.sc, t.z, { s: t.sc, R: T, lod, tint, turn: typeof turn === 'function' ? turn(T, t.sp, t.x, t.z) : turn });
      if (S.land && lod < 2) S.land.blob(t.x, t.z, (SPECIES[t.sp].spread || 2) * t.sc * 1.1, 3, 0.35);
    });
  });
}
// One placed tree.
export function one(S, sp, x, z, o = {}) {
  if (S.dry) return;
  later(S, () => { const y = o.y ?? (S.land ? S.land.h(x, z) - 0.1 : 0); plant(S.k, sp, x, y, z, { R: rng(Math.round(x * 31 + z * 17) + 9999), ...o }); if (S.land && !o.lod) S.land.blob(x, z, (SPECIES[sp].spread || 2) * (o.s || 1), 3, 0.3); });
}

// ---------------------------------------------------------------- stones
const stones = [];
function stone(v, det) {
  const id = v * 10 + det; if (stones[id]) return stones[id];
  const g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, R = rng(v * 77 + 5);
  const cuts = Array.from({ length: 9 }, () => { const a = R() * 6.28, y = R.range(-0.3, 1); return [new THREE.Vector3(Math.cos(a), y, Math.sin(a)).normalize(), R.range(0.55, 0.85)]; });
  const sq = [R.range(0.9, 1.3), R.range(0.55, 0.85), R.range(0.7, 1.0)], map = new Map(), pos = [], idx = [], q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i); const key = `${q.x.toFixed(3)},${q.y.toFixed(3)},${q.z.toFixed(3)}`;
    if (!map.has(key)) {
      q.multiplyScalar(1.15);
      for (const [n, d] of cuts) { const e = q.dot(n) - d; if (e > -0.08) q.addScaledVector(n, -(e > 0.08 ? e : (e + 0.08) ** 2 / 0.32)); }
      const w = fbm(q.x * 2.2 + v * 9 + q.y, q.z * 2.2 - q.y * 1.3, 3) - 0.5; q.multiplyScalar(1 + w * 0.35);
      map.set(key, pos.length / 3); pos.push(q.x * sq[0], q.y * sq[1], q.z * sq[2]);
    }
    idx.push(map.get(key));
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setIndex(idx); G.computeVertexNormals();
  // split along hard edges lightly by keeping smooth normals but box-mapping the texture per face
  const N = G.toNonIndexed(), P = N.attributes.position, NN = N.attributes.normal, uv = [], col = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < P.count; i += 3) {
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2);
    const f = b.clone().sub(a).cross(c.clone().sub(a)).normalize(), ax = Math.abs(f.x), ay = Math.abs(f.y), az = Math.abs(f.z);
    for (let j = 0; j < 3; j++) {
      const x = P.getX(i + j), y = P.getY(i + j), z = P.getZ(i + j);
      if (ay > ax && ay > az) uv.push(x, z); else if (ax > az) uv.push(z, -y); else uv.push(x, -y);
      const n = new THREE.Vector3().fromBufferAttribute(NN, i + j).lerp(f, 0.45).normalize(); NN.setXYZ(i + j, n.x, n.y, n.z);
      const s = 0.55 + 0.45 * smooth(-0.5, 0.3, y); col.push(s, s, s);
    }
  }
  N.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); N.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return stones[id] = N;
}
// A weathered stone of radius s, bedded into the ground.
export function stoneAt(S, R, x, y, z, s, { c = 0xbbbbbb, mat = 'crag', sy = 1, tilt = 0.3, det: d0 } = {}) {
  const k = S.k; if (k.dry) return;
  const det = d0 ?? (k.lo ? (s > 1 ? 2 : 1) : s > 1.5 ? 5 : s > 0.5 ? 3 : s > 0.15 ? 2 : 1);
  const key = skin(k, mat);
  k.geo(key, c, stone(R.int(0, 5), det), x, y + s * 0.12 * sy, z, { sx: s, sy: s * sy, sz: s, ry: R() * 6.28, rx: R.range(-tilt, tilt), rz: R.range(-tilt, tilt), uvk: s * 0.8 });
}
export function strew(S, n, box, f, seed = 3, order = 10) {
  if (S.dry) return;
  later(S, () => { const R = rng(seed), m = Math.round(n * (S.k.lo ? 0.5 : 1) * Math.min(1, S.dens + 0.2)); for (let i = 0; i < m; i++) f(R.range(box[0], box[2]), R.range(box[1], box[3]), R, i); }, order);
}

// ---------------------------------------------------------------- timber
const disc = (s, c, n, r, seg, col = [1, 1, 1]) => {
  const t = new THREE.Vector3(...n).normalize(), u = new THREE.Vector3(0, 1, 0); if (Math.abs(t.y) > 0.9) u.set(1, 0, 0); u.cross(t).normalize(); const v = t.clone().cross(u);
  const b = s.v(c[0], c[1], c[2], t.x, t.y, t.z, 0.25, 0.25, ...col, 0, 0.01, 0, 0);
  for (let i = 0; i <= seg; i++) { const a = i / seg * 6.2832, x = Math.cos(a), y = Math.sin(a); s.v(c[0] + (u.x * x + v.x * y) * r, c[1] + (u.y * x + v.y * y) * r, c[2] + (u.z * x + v.z * y) * r, t.x, t.y, t.z, 0.25 + x * 0.24, 0.25 + y * 0.24, ...col, 0, 0.01, 0, 0); if (i) s.tri(b, b + i, b + i + 1); }
};
// A felled log from a to b.
export function log(k, a, b, r0, r1 = r0 * 0.85, { bark = 'larchbark', c = [1, 1, 1], cut = [1, 1, 1], n = 10, bend = 0 } = {}) {
  if (k.dry) return;
  if (k.lo) n = 6;
  const pts = [0, 0.33, 0.66, 1].map(t => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + Math.sin(t * 3.14) * bend, lerp(a[2], b[2], t)]);
  tube(woodOf(k, bark), pts, t => lerp(r0, r1, t), { n, col: () => c, ext: () => [0, 0.03, 0, 0] });
  const e = woodOf(k, 'endgrain'), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  disc(e, a, d.map(v => -v), r0, n, cut); disc(e, b, d, r1, n, cut);
}
// A sawn stump with flared roots.
export function stumpAt(k, x, y, z, r, h, { bark = 'larchbark', c = [1, 1, 1], cut = [1, 1, 1], seed = 1 } = {}) {
  if (k.dry) return;
  const n = k.lo ? 7 : 12, R = rng(seed), ph = R() * 6;
  tube(woodOf(k, bark), [[x, y - 0.3, z], [x, y, z], [x, y + h * 0.4, z], [x, y + h, z]], t => r * (1 + 0.5 * (1 - t) ** 2), { n, col: t => c.map(v => v * (0.6 + 0.4 * t)), ext: () => [0, 0.03, 0, 0], bump: (t, a) => 1 + Math.max(0, Math.sin(a * 5 + ph)) * 0.5 * (1 - t) ** 2 });
  disc(woodOf(k, 'endgrain'), [x, y + h, z], [0, 1, 0], r, n, cut);
}
// A stack of logs along local x, turned by ry.
export function logStack(k, x, y, z, ry, { len = 5, rows = 4, r = 0.2, bark = 'larchbark', seed = 2, ground } = {}) {
  if (k.dry) return;
  const R = rng(seed), co = Math.cos(ry), si = Math.sin(ry);
  for (let j = 0; j < rows; j++) for (let i = 0; i < rows + 1 - j; i++) {
    const o = (i - (rows - j) / 2) * r * 2.05, rr = r * R.range(0.8, 1.05), l = len * R.range(0.92, 1.05), sh = R.range(-0.2, 0.2), g = R.range(0.8, 1.1);
    const P = t => { const X = x + (t + sh) * co + o * si, Z = z - (t + sh) * si + o * co; return [X, (ground ? ground(X, Z) : y) + r + j * r * 1.75, Z]; };
    log(k, P(-l / 2), P(l / 2), rr, rr * 0.85, { bark, c: [g, g, g], cut: [g, g * 0.97, g * 0.92], n: 8 });
  }
}
// A branch or stick lying about.
export function stick(k, R, x, y, z, L, r = 0.03, { bark = 'darkbark', ground, c = [0.9, 0.85, 0.8] } = {}) {
  if (k.dry) return;
  const a = R() * 6.28, s = woodOf(k, bark), pts = [];
  for (let i = 0; i <= 3; i++) { const t = i / 3, px = x + Math.cos(a + t * 0.3) * L * t, pz = z + Math.sin(a + t * 0.3) * L * t; pts.push([px, (ground ? ground(px, pz) : y) + r + Math.sin(t * 3) * r, pz]); }
  tube(s, pts, t => r * (1 - t * 0.6), { n: 4, col: () => c, ext: () => [0, 0.005, 0, 0] });
  const m = pts[2], b = a + R.range(0.5, 1) * (R() < 0.5 ? 1 : -1), e = [m[0] + Math.cos(b) * L * 0.35, m[1] + 0.03, m[2] + Math.sin(b) * L * 0.35];
  tube(s, [m, e], t => r * (0.5 - t * 0.35), { n: 3, col: () => c, ext: () => [0, 0.005, 0, 0] });
}
// A heap of cut boughs.
export function slash(k, R, x, y, z, r = 1.5, { cell = CELL.larch, turn = 0.5, n = 14, c = [0.9, 0.85, 0.8] } = {}) {
  if (k.dry) return;
  for (let i = 0; i < (k.lo ? n / 2 : n); i++) {
    const a = R() * 6.28, d = R() * r * 0.6;
    frond(k, cell, x + Math.cos(a) * d, y + R() * r * 0.35, z + Math.sin(a) * d, a + R.range(-1, 1), r * R.range(0.7, 1.2), r * 0.8, { up: R.range(0.2, 0.6), droop: 0.6, seg: 2, c, turn: turn * R.range(0.6, 1.3) });
  }
  for (let i = 0; i < 4; i++) stick(k, R, x + R.range(-r, r) * 0.5, y + 0.1, z + R.range(-r, r) * 0.5, r * 1.3, 0.035);
}

// Ground cover that keeps off paths and steep ground.
export function cover(S, o) {
  if (S.dry) return;
  const G = S.land, at = o.at || (() => 1);
  meadow(S, { ...o, at: (x, z) => { const w = G?.sample ? G.sample(x, z, 1) : 0; return w > 0.6 ? 0 : at(x, z) * (1 - w * 1.5); } });
}
export const patchy = (f = 0.12, lo = 0.4, hi = 0.6, seed = 0) => (x, z) => smooth(lo, hi, fbm(x * f + seed * 13.1, z * f - seed * 7.7, 3));
export function wind(S, k = 1, a = 0.6) { S.after(() => WIND.uWind.value.set(Math.cos(a), Math.sin(a), k, 0)); }
// Thin or thicken the sunlit air of one set.
export function air(S, k) { S.after(() => { if (S.R.air?.sun) S.R.air = { ...S.R.air, sun: S.R.air.sun * k }; }); }

// Wooded hill country around a level clearing. `flat(x,z)` is 0 on kept ground and 1 where the land may rise.
export function hillLand(S, { r0 = 25, r1 = 300, amp = 120, kind = 'hills', scale = 1400, seed = 0, bump = 1.5, flat, cx = 0, cz = 0, peaks = 200, ...o } = {}) {
  return land(S, {
    step: 1, ext: 1800, like: 'forest', layers: ['duff', 'moss', 'packed', 'meadow', 'rock'], cover: 0.4, canopy: 0.8, canopyC: 0x34401f, ...o,
    shape: () => (x, z) => {
      const d = away(S, x, z), f = flat ? flat(x, z) : smooth(1, 10, d); if (f <= 0) return o.y0 || 0;
      const r = Math.hypot(x - cx, z - cz);
      return (o.y0 || 0) + f * ((fbm(x * 0.06 + seed, z * 0.06) - 0.45) * bump * 2 + smooth(r0, r1, r) * amp * (0.25 + 1.1 * form(kind, x, z, scale, seed * 0.31, seed * 0.17)) + smooth(r1, r1 * 5, r) * peaks * form('range', x, z, 2800, seed * 0.1, 0.5));
    },
  });
}
