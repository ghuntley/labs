// Trees, undergrowth, rocks and terrain.
import * as THREE from './three.js';
import { tileOf } from './mats.js';
import { plant, sprig, frond, floraMat, season, CELL, wantFlora } from './exteriors_flora.js';
import { rng } from '../util.js';
import { adoptTerrain, layered } from './exteriors_land.js';

const PI = Math.PI;
export const leafMat = () => floraMat('leaves');
// Each plant grows from its own seed, so that callers' random streams stay as they were.
const own = (R, x, z) => rng((Math.floor(R() * 1e9) ^ Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(z * 10), 19349663)) >>> 0);
const lodOf = k => (k.lod ?? (k.far ? 3 : 0));

// Legacy atlas cells: 0 oak 1 small 2 pine 3 palm 4 grass 5 broad 6 fern 7 far conifer
const LEGACY = [CELL.broad, CELL.birch, CELL.fir, CELL.palm, CELL.grass, CELL.tropic, CELL.fern, CELL.fir];
export function card(k, i, c, x, y, z, w, h, ry, tilt = 0, nrm) {
  if (k.dry) return;
  wantFlora(k); const S = season(c);
  sprig(k, LEGACY[i] ?? CELL.broad, x, y, z, w, h, ry, { tilt, c: S.c, turn: S.turn, n: nrm?.([x, y + h / 2, z]) });
}

const BROAD = ['elm', 'locust', 'elm', 'poplar'];
// `kind` may name a species of exteriors_flora.js.
export function tree(k, R, x, z, s = 1, y = 0, tint = 0xffffff, kind = 0) {
  if (k.dry) return;
  const r = own(R, x, z), name = typeof kind === 'string' ? kind : k.species || BROAD[Math.floor(r() * BROAD.length)];
  plant(k, name, x, y, z, { s: s * (name === 'poplar' ? 0.75 : 0.9) * r.range(0.9, 1.1), R: r, tint, lod: lodOf(k) });
}
export function pine(k, R, x, z, s = 1, y = 0, tint = 0xddeedd) {
  if (k.dry) return;
  const r = own(R, x, z), q = r(), name = k.conifer || (q < 0.5 ? 'larch' : q < 0.8 ? 'fir' : 'pine');
  plant(k, name, x, y, z, { s: s * 12.5 / (name === 'larch' ? 18 : name === 'fir' ? 14 : 15), R: r, tint, lod: lodOf(k) });
}
export function deadTree(k, R, x, z, s = 1, y = 0) {
  if (k.dry) return;
  const r = own(R, x, z); plant(k, 'snag', x, y, z, { s: s * r.range(0.7, 1.1), R: r, lod: Math.min(1, lodOf(k)) });
}
export function palm(k, R, x, z, s = 1, y = 0) {
  if (k.dry) return;
  const r = own(R, x, z); plant(k, 'palm', x, y, z, { s, R: r, lod: Math.min(2, lodOf(k)) });
}
export function bush(k, R, x, z, s = 1, y = 0, tint = 0xffffff, kind = 1) {
  if (k.dry) return;
  const r = own(R, x, z); plant(k, typeof kind === 'string' ? kind : r() < 0.5 ? 'shrub' : 'shrub2', x, y, z, { s: s * 0.9, R: r, tint, lod: k.lod ?? 0 });
}
export function tuft(k, R, x, z, s = 1, y = 0, tint = 0xffffff) {
  const a = R() * 3; if (k.dry) return;
  const S = season(tint), dry = S.turn > 0 || k.dryGrass, c = dry ? [1, 1, 1].map((v, i) => v * (S.turn > 0 ? 0.9 : S.c[i])) : S.c;
  const n = k.lo ? 2 : 3;
  for (let i = 0; i < n; i++) sprig(k, dry ? CELL.dry : CELL.grass, x, y - 0.04, z, 1.1 * s, 0.75 * s, a + i * PI / n, { tilt: (i % 2 ? 0.2 : -0.2), c, sway: 0.05, flip: i === 1 });
}
export function fern(k, R, x, z, s = 1, y = 0, tint = 0xffffff) {
  const n = k.lo ? 5 : 8; if (k.dry) return;
  const S = season(tint);
  for (let i = 0; i < n; i++) frond(k, CELL.fern, x, y, z, i / n * 6.28 + R(), 0.9 * s * (0.8 + (i % 3) * 0.15), 0.75 * s, { up: 1.0, droop: 0.85, c: S.c, turn: S.turn * 0.6, seg: k.lo ? 2 : 3 });
}
export function broadleaf(k, R, x, z, s = 1, y = 0) {
  if (k.dry) return;
  for (let i = 0; i < (k.lo ? 3 : 6); i++) { const a = i * 2.4 + R(); frond(k, CELL.tropic, x, y, z, a, 1.3 * s, 1.3 * s, { up: 1.3, droop: 0.9, seg: 2 }); }
}


const rockG = {};
// `cut` > 0 gives a finer stone with sheared faces and chipped edges.
export function rockGeo(cut = 0, detail = cut ? 4 : 2) {
  const id = cut + ':' + detail; if (rockG[id]) return rockG[id];
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3(), map = new Map(), pos = [], idx = [], uv = [];
  const planes = cut ? Array.from({ length: 7 }, (_, i) => { const a = i * 2.4 + cut * 1.7, y = Math.sin(i * 1.3 + cut) * 0.8; return [new THREE.Vector3(Math.cos(a), y, Math.sin(a)).normalize(), 0.72 + 0.12 * Math.sin(i * 5 + cut)]; }) : [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const key = [v.x, v.y, v.z].map(a => a.toFixed(3)).join();
    if (!map.has(key)) {
      const o = cut * 3.1, n = 1 + 0.22 * Math.sin(v.x * 3.1 + v.y * 1.7 + o) * Math.sin(v.z * 2.9 + 1 + o) + 0.1 * Math.sin(v.x * 7 + v.z * 6 + o);
      v.multiplyScalar(n);
      if (cut) {
        for (const [N, d] of planes) { const e = v.dot(N) - d; if (e > 0) v.addScaledVector(N, -e * 0.85); }
        v.multiplyScalar(1 + 0.035 * Math.sin(v.x * 13 + v.y * 9 + o) * Math.sin(v.z * 11 - v.y * 7) + 0.02 * Math.sin(v.y * 23 + o));
      }
      v.y *= 0.75; map.set(key, pos.length / 3); pos.push(v.x, v.y, v.z); uv.push(v.x * 2 + v.y, v.z * 2 + v.y);
    }
    idx.push(map.get(key));
  }
  const G = rockG[id] = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx); G.computeVertexNormals();
  return G;
}
export const rock = (k, R, x, y, z, s, c = 0xbbbbbb, mat = 'rock') => { const ry = R() * 6; return k.geo(mat, c, k.lo ? rockGeo() : rockGeo(1 + Math.floor(ry * 10) % 4, s > 0.8 ? 4 : 3), x, y, z, { s, ry, uvk: s * 1.6, round: s * 0.85 }); };

// Cheap value noise for terrain.
export function noise2(x, z) {
  const h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
}
export const fbm2 = (x, z, o = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * noise2(x * f + i * 17, z * f); a *= 0.5; f *= 2.03; } return s; };

// Heightfield centred on (cx,cz). With `warp` the grid is dense in the middle and stretches outward.
export function terrain(k, mat, c, cx, cz, size, fn, o = {}) {
  if (k.dry) return;
  // natural ground is rebuilt with layered cover once the set is known; `plain` keeps the single surface
  if (layered(mat) && !o.plain && o.ground !== false && k.stack.length === 1 && size >= 200) { adoptTerrain(k, mat, c, cx, cz, size, fn, o, () => sheet(k, mat, c, cx, cz, size, fn, o)); return; }
  sheet(k, mat, c, cx, cz, size, fn, o);
}
function sheet(k, mat, c, cx, cz, size, fn, { n = 64, warp = 1, tint, ground = true, tile = 1 } = {}) {
  k.lands.push({ x: cx, z: cz, r: size / 2, fn, mat, col: new THREE.Color(c) });
  if (k.lo) n = Math.round(n * 0.6);
  const was = k.ground; k.ground = ground;
  const b = k.begin(mat, cx, cz, c), t = tileOf(mat) * tile, base = b.k, col = new THREE.Color(), e = size / n * 0.5;
  const at = i => { const u = i / n * 2 - 1; return Math.sign(u) * Math.abs(u) ** warp * size / 2; };
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = cx + at(i), z = cz + at(j), y = fn(x, z);
    const d = Math.max(e * 0.3, Math.min(e * 2, Math.hypot(x - cx, z - cz) / n * warp));
    const nx = fn(x - d, z) - fn(x + d, z), nz = fn(x, z - d) - fn(x, z + d);
    col.copy(k._c); if (tint) tint(col, x, y, z);
    k.vert(b, x, y, z, nx, 2 * d, nz, x / t, z / t, col);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i; b.i.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
  k.ground = was;
}
