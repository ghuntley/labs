// Outdoor helpers: scattered vegetation, distant hills, sun shafts and canopy cover.
import * as THREE from '../../../vendor/three.module.min.js';
import { material, lit, extend } from './mats.js';
import { instances, xform, own } from './kit.js';
import { LEAF } from './atlas.js';
import { rng, fbm, smooth } from '../../../core/math.js';

// Ground from the shared terrain builder. `outer` defaults to the same height function.
export function ground(S, o) { return S.add(S.R.terrain({ extend: 300, outer: o.height, material: typeof o.layers?.[0] === 'string' ? o.layers[0] : o.layers?.[0]?.material, ...o })); }
export const cover = (S, o) => S.add(S.R.scatter(o));

// Collects placements per model and emits instanced meshes, bucketed so far cells can be culled.
export class Scatter {
  constructor(S, kit, seed = 1) { this.S = S; this.kit = kit; this.r = rng(seed); this.by = new Map(); this.density = S.q.density ?? 1; }
  add(model, x, y, z, s = 1, o = {}) {
    const k = model + '|' + (o.group || '');
    if (!this.by.has(k)) this.by.set(k, { model, o, list: [] });
    this.by.get(k).list.push({ m: xform(x, y, z, o.ry ?? this.r() * 6.283, s, o.rx || 0, o.rz || 0), c: o.c, x, z });
  }
  spread(n, box, fn, fixed) { const N = Math.round(n * (fixed ? 1 : this.density)); for (let i = 0; i < N; i++) fn(this.r.range(box[0], box[2]), this.r.range(box[1], box[3]), this.r); }
  tint(base = 0xffffff, v = 0.15, warm = 0.05) { const k = 1 + this.r.range(-v, v), w = this.r.range(-warm, warm); return new THREE.Color(base).multiply(new THREE.Color(k * (1 + w), k, k * (1 - w))); }
  async flush() {
    const cull = [], lods = [];
    for (const { model, o, list } of this.by.values()) {
      const node = this.kit.nodes[model]; if (!node) { console.warn('no model', model); continue; }
      const mats = { ...this.S.mats }; if (o.sway !== undefined) mats.leaf = await material('leaf', { sway: o.sway, swayH: o.swayH || 0 });
      if (o.mats) Object.assign(mats, o.mats);
      const cell = o.cell || 0, cells = new Map();
      for (const it of list) { const k = cell ? Math.floor(it.x / cell) + ',' + Math.floor(it.z / cell) : 0; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(it); }
      if (o.lod && this.kit.nodes[o.lod]) {
        // Detailed copies near the camera, cheap ones beyond.
        const hi = this.S.add(instances(node, list, { mats, shadow: o.shadow, noEdges: true })), lo = this.S.add(instances(this.kit.nodes[o.lod], list, { mats, shadow: false, noEdges: true }));
        const R2 = (o.lodDist || 45) ** 2, last = new THREE.Vector3(1e9, 0, 0), col = new THREE.Color();
        const fill = (g, items) => { for (const im of g.children) { items.forEach((it, i) => { im.setMatrixAt(i, it.m); if (im.instanceColor) im.setColorAt(i, col.set(it.c ?? 0xffffff)); }); im.count = items.length; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.frustumCulled = false; } g.visible = items.length > 0; };
        lods.push(p => { if (p.distanceToSquared(last) < 16) return; last.copy(p); const a = [], b = []; for (const it of list) ((it.x - p.x) ** 2 + (it.z - p.z) ** 2 < R2 ? a : b).push(it); fill(hi, a); fill(lo, b); });
        continue;
      }
      for (const l of cells.values()) {
        const g = this.S.add(instances(node, l, { mats, shadow: o.shadow, noEdges: true }));
        if (o.near) { const b = new THREE.Box3().setFromObject(g); cull.push([g, b.getCenter(new THREE.Vector3()), b.getSize(new THREE.Vector3()).length() / 2 + o.near]); }
      }
    }
    if (cull.length || lods.length) this.S.tick(() => { const p = this.S.R.camera.position; for (const [g, c, d] of cull) g.visible = p.distanceTo(c) < d; for (const f of lods) f(p); });
    this.by.clear();
  }
}
export const TREE = { cell: 100, group: 't' };
// Trees that swap to a cheap model with distance.
export const lodTree = (S, lod, d = 50) => ({ group: 'lod', lod, lodDist: d * [0.4, 0.6, 0.85, 1, 1.3][S.level] });
export const FAR = { cell: 0, shadow: false, group: 'lo' };
export const GRASS = { sway: 0.1, swayH: 0.7, shadow: false, cell: 32, near: 50, group: 'g' };
export const PLANT = { sway: 0.07, swayH: 1.2, shadow: false, cell: 48, near: 75, group: 'p' };
export const BUSH = { cell: 100, group: 'b' };
export const SMALL = { group: 's', shadow: false };

// Rolling backdrop ring.
export function hills(S, o = {}) {
  const { r0 = 150, r1 = 600, h = 60, y = 0, seg = 128, rows = 12, seed = 3, color = '#4a6a30', color2 = '#6a7a50', rock = '#7a7a80', cx = 0, cz = 0, mask, a0 = 0, a1 = Math.PI * 2 } = o;
  const P = [], C = [], I = [], a = new THREE.Color(color), b = new THREE.Color(color2), k = new THREE.Color(rock), c = new THREE.Color();
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
    const t = j / rows, an = a0 + (i / seg) * (a1 - a0), r = r0 + (r1 - r0) * t * t, x = cx + Math.cos(an) * r, z = cz + Math.sin(an) * r;
    const n = fbm(x / 160 + seed, z / 160, 4, seed), ridge = 1 - Math.abs(fbm(x / 90, z / 90 + seed, 3, seed + 5) * 2 - 1);
    const e = (smooth(t * 2.2) * (0.25 + n * 1.3) + ridge * ridge * 0.5 * t) * h * (mask ? mask(an, x, z) : 1);
    P.push(x, y + e - (j === 0 ? 4 : 0), z);
    c.lerpColors(a, b, fbm(x / 40, z / 40, 2, seed)).lerp(k, smooth((e / h - 0.7) * 2)); C.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const p = j * (seg + 1) + i, q = p + seg + 1; I.push(p, p + 1, q, p + 1, q + 1, q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
  const m = extend(lit({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }, { lite: true, rim: 0 }), { color: 'diffuseColor.rgb *= .7 + .6 * texture2D(s2Noise, vS2W.xz * .02).g * (.6 + .8 * texture2D(s2Noise, vS2W.xz * .11).b);' });
  return S.add(own(new THREE.Mesh(g, m)));
}

// Shafts of sunlight falling onto ground points [x, y, z, width].
export function sunShafts(S, pts, o = {}) {
  if (S.level < 1) return [];
  const d = new THREE.Vector3(...(o.dir || S.R.look?.dir || S.def.env?.sun?.dir || [0.5, 0.8, 0.3])).normalize(), len = o.len || 22;
  const list = S.level < 2 ? pts.slice(0, 4) : pts;
  return list.map(([x, y, z, w = 2]) => S.volume({ kind: 'shaft', pos: [x + d.x * len, y + d.y * len, z + d.z * len], to: [x - d.x * 3, y - d.y * 3, z - d.z * 3], radius: w / 2, density: o.density ?? 0.35, intensity: o.k ?? 1, color: o.color, tag: 'sun' }));
}

// A loose ceiling of foliage cards that closes the sky over deep woods. holes(x,z) -> 0..1 openness.
export async function canopy(S, o) {
  const r = rng(o.seed || 5), P = [], N = [], U = [], C = [], I = []; let n = 0;
  const [x0, z0, x1, z1] = o.box, kinds = o.kinds || ['oak', 'beech'];
  for (let i = 0; i < o.n * (S.level < 2 ? 0.6 : 1); i++) {
    const x = r.range(x0, x1), z = r.range(z0, z1); if (o.holes && r() < o.holes(x, z)) continue;
    const y = (o.y || 16) + r.range(-3, 4) + (o.height?.(x, z) || 0), s = (o.size || 5) * r.range(0.7, 1.3), a = r() * 6.28, tilt = r.range(-0.5, 0.5);
    const ax = new THREE.Vector3(Math.cos(a), tilt, Math.sin(a)).multiplyScalar(s), ay = new THREE.Vector3(-Math.sin(a), r.range(-0.5, 0.5), Math.cos(a)).multiplyScalar(s);
    const [u0, v0, u1, v1] = LEAF[r.pick(kinds)], k = (o.k || 0.6) * r.range(0.7, 1.2);
    for (const [i1, j1, u, v] of [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]]) {
      P.push(x + ax.x * i1 + ay.x * j1, y + ax.y * i1 + ay.y * j1, z + ax.z * i1 + ay.z * j1); N.push(i1 * 0.3, 0.9, j1 * 0.3); U.push(u, v); C.push(k, k, k);
    }
    I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const mesh = new THREE.Mesh(g, await material('leaf', { sway: 0.08 })); mesh.castShadow = !!o.shadow && S.level > 1;
  return S.add(mesh);
}
