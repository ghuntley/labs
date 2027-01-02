// Trees, undergrowth, rocks and terrain.
import * as THREE from './three.js';
import { TEX, patch, tileOf } from './mats.js';

const PI = Math.PI;
let leaf;
export function leafMat() {
  if (leaf) return leaf;
  const m = new THREE.MeshStandardMaterial({ map: TEX.foliage, alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.75 });
  patch(m, 'leaf', {
    macro: 0.3, sss: true, vpars: 'uniform float uTime;\n',
    vmain: 'float sw = sin(uTime * 1.1 + position.x * 0.21 + position.z * 0.17) + 0.4 * sin(uTime * 2.7 + position.y); transformed.x += sw * 0.035; transformed.z += sw * 0.025;',
    frag: [['#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'],
      ['#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.05;\ngSss = vec4(0.45, 0.6, 0.15, 0.7); gSssN = normal; gThru = 0.9;']],
  });
  m.userData.shared = true; return leaf = m;
}
// atlas cells (flipY off): 0 oak 1 small 2 pine 3 palm 4 grass 5 broad 6 fern 7 far conifer
const UV = i => { const u = (i % 4) * 0.25, v = i < 4 ? 0 : 0.5; return [u, v + 0.5, u + 0.25, v + 0.5, u + 0.25, v, u, v]; };

function quad(k, i, c, P, nrm, sh = [0.6, 0.6, 1, 1], rot = 0) {
  k.custom.leaf = leafMat();
  const b = k.begin('leaf', P[0][0], P[0][2], c), uv = UV(i), base = b.k;
  for (let j = 0; j < 4; j++) { const p = P[j], n = nrm(p), q = (j + rot) % 4; k.vert(b, p[0], p[1], p[2], n[0], n[1], n[2], uv[q * 2], uv[q * 2 + 1], k._c, sh[j]); }
  b.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
}
export function card(k, i, c, x, y, z, w, h, ry, tilt = 0, nrm) {
  if (k.dry) return;
  const cs = Math.cos(ry), sn = Math.sin(ry), st = Math.sin(tilt), ct = Math.cos(tilt);
  const P = [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(([px, py]) => [x + px * cs + st * py * sn, y + py * ct, z - px * sn + st * py * cs]);
  quad(k, i, c, P, nrm || (p => [(p[0] - x) * 0.4, 1, (p[2] - z) * 0.4]));
}
// A frond growing outward from a point.
function frond(k, i, c, o, a, L, w, up, droop, seg = 3, nrm) {
  if (k.dry) return;
  k.custom.leaf = leafMat();
  const dx = Math.cos(a), dz = Math.sin(a), b = k.begin('leaf', o[0], o[2], c), uv = UV(i), base = b.k;
  for (let j = 0; j <= seg; j++) {
    const t = j / seg, r = L * t, yy = o[1] + (up * t - droop * t * t) * L;
    for (const s of [-1, 1]) {
      const p = [o[0] + dx * r - dz * w * s, yy - Math.abs(s) * w * 0.15, o[2] + dz * r + dx * w * s], n = nrm ? nrm(p) : [dx * 0.4, 1, dz * 0.4];
      if (i === 2) k.vert(b, ...p, ...n, uv[0] + 0.25 * t, uv[1] - (s * 0.5 + 0.5) * 0.5, k._c, 0.55 + t * 0.45);
      else k.vert(b, ...p, ...n, s < 0 ? uv[0] : uv[2], uv[1] - 0.5 * t, k._c, 0.55 + t * 0.45);
    }
    if (j) { const q = base + j * 2; b.i.push(q - 2, q - 1, q, q - 1, q + 1, q); }
  }
}

// The flare and buttress roots where a trunk meets the ground.
function roots(k, x, y, z, r, c) {
  k.cyl('bark', c, x, y - 0.2, z, r * 1.5, r * 2.2, { r2: r * 0.95, n: 10, open: true });
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + x + z; k.rod('bark', c, [x + Math.cos(a) * r * 0.6, y + r * 0.9, z + Math.sin(a) * r * 0.6], [x + Math.cos(a) * r * 2.6, y - 0.08, z + Math.sin(a) * r * 2.6], r * 0.3, 5); }
}
export function tree(k, R, x, z, s = 1, y = 0, tint = 0xffffff, kind = 0) {
  if (k.dry) return;
  const h = R.range(2.6, 3.8) * s, lx = R.range(-0.4, 0.4) * s, lz = R.range(-0.4, 0.4) * s;
  k.cyl('bark', 0xaaaaaa, x, y - 0.3, z, 0.3 * s, h * 0.7 + 0.3, { r2: 0.22 * s, n: k.lo ? 5 : 8, open: true });
  if (!k.lo) roots(k, x, y, z, 0.3 * s, 0xaaaaaa);
  const top = [x + lx, y + h * 1.5, z + lz], mid = [x, y + h * 0.65, z];
  k.rod('bark', 0xaaaaaa, mid, top, 0.2 * s, 6);
  const cy = y + h + 1.8 * s, r = 2.8 * s, clumps = k.lo ? 4 : 7;
  for (let i = 0; i < clumps; i++) {
    const a = i * 2.4 + R(), d = i ? r * R.range(0.5, 0.95) : 0, cx = x + lx + Math.cos(a) * d, cz = z + lz + Math.sin(a) * d, cyy = cy + R.range(-0.9, 1.3) * s + (i ? 0 : 1.2 * s);
    if (i && !k.lo) k.rod('bark', 0x999999, [x + lx * 0.5, y + h * (0.9 + R() * 0.4), z + lz * 0.5], [cx, cyy, cz], 0.08 * s, 4);
    const n = k.lo ? 3 : 5, w = r * R.range(0.9, 1.25);
    for (let j = 0; j < n; j++) {
      const ox = R.range(-0.5, 0.5) * s, oz = R.range(-0.5, 0.5) * s, oy = R.range(-0.5, 0.5) * s;
      card(k, (i + j) % 3 ? kind : 1, tint, cx + ox, cyy + oy - w / 2, cz + oz, w, w, R() * PI, R.range(-0.9, 0.9), p => [p[0] - x, (p[1] - cy) * 1.2 + 1.2 * s, p[2] - z]);
    }
  }
}
export function pine(k, R, x, z, s = 1, y = 0, tint = 0xddeedd) {
  if (k.dry) return;
  const h = R.range(10, 15) * s;
  if (k.far) { const a0 = R() * 3; for (let i = 0; i < 2; i++) card(k, 7, tint, x, y - 0.5, z, h * 0.62, h * 1.05, a0 + i * PI / 2, 0, p => [p[0] - x, 3, p[2] - z]); return; }
  k.cyl('bark', 0x998877, x, y - 0.3, z, 0.32 * s, h, { r2: 0.05 * s, n: 7, open: true });
  if (!k.lo) { roots(k, x, y, z, 0.32 * s, 0x998877); for (let i = 0; i < 3; i++) { const a = x * 3 + i * 2.1, yy = y + h * (0.1 + i * 0.04); k.rod('bark', 0x887766, [x, yy, z], [x + Math.cos(a) * 0.8 * s, yy - 0.15, z + Math.sin(a) * 0.8 * s], 0.035 * s, 4); } }
  const tiers = k.lo ? 7 : 12;
  for (let t = 0; t < tiers; t++) {
    const u = t / tiers, yy = y + h * (0.22 + u * 0.75), L = (1 - u) * 3.2 * s + 0.7 * s, n = k.lo ? 4 : 6;
    for (let i = 0; i < n; i++) frond(k, 2, tint, [x, yy + R() * 0.4, z], i / n * 6.28 + t * 1.3 + R() * 0.5, L * R.range(0.8, 1.15), L * 0.42, 0.15, 0.45, 2, p => [p[0] - x, 1.5 * s, p[2] - z]);
  }
  card(k, 7, tint, x, y + h * 0.15, z, h * 0.4, h * 0.9, R() * 3, 0, p => [p[0] - x, 3, p[2] - z]);
}
export function deadTree(k, R, x, z, s = 1, y = 0) {
  if (k.dry) return;
  const h = R.range(5, 9) * s, top = [x + R.range(-0.6, 0.6) * s, y + h, z + R.range(-0.6, 0.6) * s];
  k.cyl('bark', 0x665e58, x, y - 0.3, z, 0.28 * s, h * 0.6, { r2: 0.16 * s, n: 6, open: true });
  if (!k.lo) roots(k, x, y, z, 0.28 * s, 0x665e58);
  k.rod('bark', 0x665e58, [x, y + h * 0.5, z], top, 0.13 * s, 5);
  for (let i = 0; i < (k.lo ? 4 : 7); i++) {
    const u = R.range(0.4, 0.9), a = R() * 6.28, L = R.range(1.2, 2.8) * s, o = [x + (top[0] - x) * u, y + h * u, z + (top[2] - z) * u];
    const e = [o[0] + Math.cos(a) * L, o[1] + L * 0.7, o[2] + Math.sin(a) * L]; k.rod('bark', 0x665e58, o, e, 0.06 * s, 4);
    k.rod('bark', 0x665e58, e, [e[0] + Math.cos(a + 0.7) * L * 0.5, e[1] + L * 0.5, e[2] + Math.sin(a + 0.7) * L * 0.5], 0.03 * s, 3);
  }
}
export function palm(k, R, x, z, s = 1, y = 0) {
  if (k.dry) return;
  const h = R.range(7, 12) * s, lx = R.range(-1.5, 1.5) * s, lz = R.range(-1.5, 1.5) * s; let p = [x, y - 0.2, z];
  for (let i = 1; i <= 6; i++) { const t = i / 6, q = [x + lx * t * t * 1.5, y + h * t, z + lz * t * t * 1.5]; k.rod('bark', 0xd8c8b0, p, q, (0.24 - t * 0.1) * s, 7); p = q; }
  const n = k.lo ? 7 : 12;
  for (let i = 0; i < n; i++) frond(k, 3, 0xffffff, p, i / n * 6.28 + R(), 4.2 * s * R.range(0.8, 1.1), 1.3 * s, R.range(0.3, 1.0), 1.1, 4);
  for (let i = 0; i < 3; i++) k.ball('matte', 0x4a3a20, p[0] + Math.cos(i * 2) * 0.25, p[1] - 0.3, p[2] + Math.sin(i * 2) * 0.25, 0.16 * s);
}
export function bush(k, R, x, z, s = 1, y = 0, tint = 0xffffff, kind = 1) {
  if (k.dry) return;
  for (let i = 0; i < (k.lo ? 3 : 5); i++) card(k, kind, tint, x + R.range(-0.3, 0.3) * s, y - 0.15, z + R.range(-0.3, 0.3) * s, 1.9 * s, 1.6 * s, i * 1.2 + R(), R.range(-0.3, 0.3), p => [p[0] - x, p[1] - y + 0.5, p[2] - z]);
}
export function tuft(k, R, x, z, s = 1, y = 0, tint = 0xffffff) { const a = R() * 3; card(k, 4, tint, x, y - 0.05, z, 1.2 * s, 0.9 * s, a); if (!k.lo) card(k, 4, tint, x, y - 0.05, z, 1.2 * s, 0.9 * s, a + 1.57); }
export function fern(k, R, x, z, s = 1, y = 0, tint = 0xffffff) { const n = k.lo ? 4 : 7; for (let i = 0; i < n; i++) frond(k, 6, tint, [x, y, z], i / n * 6.28 + R(), 1.1 * s, 0.4 * s, 0.9, 0.8, 2); }
export function broadleaf(k, R, x, z, s = 1, y = 0) { for (let i = 0; i < 3; i++) card(k, 5, 0xffffff, x, y - 0.1, z, 2 * s, 1.6 * s, i * 1.05 + R()); }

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
export function terrain(k, mat, c, cx, cz, size, fn, { n = 64, warp = 1, tint, ground = true, tile = 1 } = {}) {
  if (k.dry) return;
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
