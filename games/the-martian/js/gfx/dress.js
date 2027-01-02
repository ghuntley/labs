// Set dressing: loose objects scattered over tables, floors and walls, and the occlusion they cast on the floor.
import * as THREE from './three.js';
import { model } from './assets.js';
import { ENV, variant } from './shade.js';
import { HeightGrid, scatterOn, soften } from '../../core/scatter.js';
import { rng } from '../../core/util.js';

export const THEMES = {
  desk: ['mug', 'mug2', 'papers', 'papers', 'books', 'pens', 'bottle', 'phone', 'succulent', 'tablet', 'clipboard'],
  lab: ['beakers', 'scope', 'vials', 'vials', 'samplebox', 'clipboard', 'tablet', 'handtools'],
  hab: ['rations', 'tray', 'tablet', 'mug', 'handtools', 'clipboard', 'bottle'],
  bench: ['toolbox', 'handtools', 'handtools', 'laptop', 'clipboard', 'mug2', 'papers'],
  meet: ['mug', 'papers', 'laptop', 'bottle', 'tablet', 'mug2'],
  control: ['mug', 'papers', 'clipboard', 'phone', 'bottle', 'tablet'],
  officeFloor: ['wastebin', 'carton', 'plantpot', 'cartons'],
  labFloor: ['case', 'trolley', 'gasbottle', 'extinguisher', 'cartons', 'coil', 'drum', 'cone', 'wastebin'],
  habFloor: ['case', 'duffel', 'jerrycan', 'coil', 'case', 'extinguisher'],
  base: ['cargo', 'cargo', 'gastank', 'case', 'drum', 'pallet'],
};

let K = null, dusty = null;
export async function loadClutter() { return (K ||= await model('clutterkit')); }
const size = (n) => { const b = K.parts[n].geo.boundingBox; return { w: b.max.x - b.min.x, h: b.max.y - b.min.y, d: b.max.z - b.min.z }; };
const item = (name) => { const s = size(name); return { name, r: Math.max(0.05, (s.w + s.d) * 0.22) }; };

// Top-down heights of a geometry in its own frame, cached.
function gridOf(geo, cell = 0.04) {
  if (geo.userData.grid) return geo.userData.grid;
  const b = geo.boundingBox, g = new HeightGrid(b.min.x - cell, b.min.z - cell, b.max.x - b.min.x + 2 * cell, b.max.z - b.min.z + 2 * cell, cell);
  const P = geo.attributes.position, I = geo.index.array, v = (i) => [P.getX(i), P.getY(i), P.getZ(i)];
  for (let i = 0; i < I.length; i += 3) g.tri(v(I[i]), v(I[i + 1]), v(I[i + 2]));
  return (geo.userData.grid = g);
}

export class Clutter {
  constructor(seed, density = 1) { this.R = rng(seed); this.seed = String(seed); this.k = density; this.list = []; this.taken = []; this.n = 0; }
  pick(a) { return a[(this.R() * a.length) | 0]; }
  put(name, x, y, z, yaw = 0, s = 1) { this.list.push({ name, x, y, z, yaw, s }); return this; }
  // Small things on the level top of a piece of furniture.
  on(mesh, theme, count, { lo = 0.6, hi = 1.3, face = true, avoid } = {}) {
    if (!mesh || !K) return this;
    const items = THEMES[theme].map(item), n = Math.round(count * this.k + this.R() * 0.5);
    mesh.updateMatrixWorld(true);
    const spots = scatterOn(gridOf(mesh.geometry), items, n, this.seed + this.n++, { lo, hi, ok: avoid ? (x, z, r) => !avoid(x, z, r) : undefined });
    const v = new THREE.Vector3();
    for (const s of spots) {
      v.set(s.x, s.y, s.z).applyMatrix4(mesh.matrixWorld);
      const round = ['mug', 'mug2', 'pens', 'bottle', 'succulent', 'handtools'].includes(s.name);
      this.put(s.name, v.x, v.y, v.z, mesh.rotation.y + (face && !round ? (this.R() - 0.5) * 0.7 : s.yaw));
    }
    return this;
  }
  // Larger things standing along the walls of a w x d room, clear of `keep` [{x, z, r}].
  alongWalls(w, d, theme, count, keep = [], { walls = 'nsew', y = 0, inset = 0.08 } = {}) {
    const n = Math.round(count * this.k);
    for (let i = 0, t = 0; i < n && t < n * 12; t++) {
      const name = this.pick(THEMES[theme]), s = size(name), side = walls[(this.R() * walls.length) | 0], u = this.R() * 2 - 1, off = s.d / 2 + inset;
      const [x, z, yaw] = { n: [u * (w / 2 - s.w), -d / 2 + off, 0], s: [u * (w / 2 - s.w), d / 2 - off, Math.PI], w: [-w / 2 + off, u * (d / 2 - s.w), Math.PI / 2], e: [w / 2 - off, u * (d / 2 - s.w), -Math.PI / 2] }[side];
      if (this.place(name, x, y, z, yaw + (this.R() - 0.5) * 0.3, keep)) i++;
    }
    return this;
  }
  // Around the inside of a circle, facing inward.
  around(r, theme, count, keep = [], y = 0) {
    const n = Math.round(count * this.k);
    for (let i = 0, t = 0; i < n && t < n * 12; t++) {
      const name = this.pick(THEMES[theme]), a = this.R() * Math.PI * 2, rr = r - size(name).d / 2 - this.R() * 0.3;
      if (this.place(name, Math.sin(a) * rr, y, Math.cos(a) * rr, a + Math.PI + (this.R() - 0.5) * 0.8, keep)) i++;
    }
    return this;
  }
  // A loose group near (x, z).
  group(x, z, spread, theme, count, keep = [], ground = () => 0) {
    const n = Math.max(1, Math.round(count * this.k));
    for (let i = 0, t = 0; i < n && t < n * 12; t++) {
      const name = this.pick(Array.isArray(theme) ? theme : THEMES[theme]), px = x + (this.R() - 0.5) * 2 * spread, pz = z + (this.R() - 0.5) * 2 * spread;
      if (this.place(name, px, ground(px, pz), pz, this.R() * 6.283, keep)) i++;
    }
    return this;
  }
  place(name, x, y, z, yaw, keep) {
    const s = size(name), r = Math.max(s.w, s.d) * 0.5;
    const hit = (o) => (o.test ? o.test(x, z, r) : Math.hypot(o.x - x, o.z - z) < o.r + r);
    if (keep.some(hit) || this.taken.some(hit)) return false;
    this.taken.push({ x, z, r }); this.put(name, x, y, z, yaw); return true;
  }
  build(parent, { cast = true, dust = 0 } = {}) {
    const mat = dust ? (dusty ||= variant(K.mat, { dust })) : K.mat;
    const by = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
    for (const o of this.list) { if (!by.has(o.name)) by.set(o.name, []); by.get(o.name).push(o); }
    for (const [name, L] of by) {
      const im = new THREE.InstancedMesh(K.parts[name].geo, mat, L.length);
      L.forEach((o, i) => im.setMatrixAt(i, M.compose(P.set(o.x, o.y, o.z), Q.setFromAxisAngle(up, o.yaw), S.setScalar(o.s))));
      im.computeBoundingSphere(); im.castShadow = cast && size(name).h > 0.15; im.receiveShadow = true; im.name = name; parent.add(im);
    }
    return this;
  }
}

// Footprints of everything standing in a group, as keep-out circles and boxes.
export function footprints(group) {
  const out = [];
  group.updateMatrixWorld(true);
  for (const o of group.children) {
    if (!o.isMesh || !o.geometry.userData.shared) continue;
    const g = o.geometry.boundingBox; if (o.position.y > 1.5) continue;
    const s = o.scale.x, c = Math.cos(o.rotation.y), sn = Math.sin(o.rotation.y), cx = ((g.min.x + g.max.x) / 2) * s, cz = ((g.min.z + g.max.z) / 2) * s;
    const hw = ((g.max.x - g.min.x) / 2) * s, hd = ((g.max.z - g.min.z) / 2) * s, x = o.position.x + cx * c + cz * sn, z = o.position.z - cx * sn + cz * c;
    out.push({ x, z, hw, hd, c, sn, top: g.max.y * s, test(px, pz, r) { const dx = px - x, dz = pz - z, lx = dx * c - dz * sn, lz = dx * sn + dz * c; return Math.abs(lx) < hw + r && Math.abs(lz) < hd + r; } });
  }
  return out;
}

// Bakes how much each patch of floor is hemmed in by furniture and walls.
let floorTex = null;
export function floorOcclusion(feet, clutter, { half = 8, room, circle, k = 0.8 } = {}) {
  const N = 128, cell = (2 * half) / N, occ = new Float32Array(N * N);
  const all = [...feet];
  for (const o of clutter?.list || []) if (o.y < 0.3 && K) { const s = size(o.name); if (K.parts[o.name].geo.boundingBox.min.y > -0.05) all.push({ x: o.x, z: o.z, hw: (s.w / 2) * o.s, hd: (s.d / 2) * o.s, c: Math.cos(o.yaw), sn: Math.sin(o.yaw), top: s.h }); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -half + (i + 0.5) * cell, z = -half + (j + 0.5) * cell; let v = 0;
    if (room && (Math.abs(x) > room[0] || Math.abs(z) > room[1])) v = 0.8;
    if (circle && Math.hypot(x, z) > circle) v = 0.8;
    occ[j * N + i] = v;
  }
  for (const f of all) {
    const R = Math.hypot(f.hw, f.hd), w = Math.min(1, 0.35 + f.top * 0.6);
    const i0 = Math.max(0, ((f.x - R + half) / cell) | 0), i1 = Math.min(N - 1, ((f.x + R + half) / cell) | 0), j0 = Math.max(0, ((f.z - R + half) / cell) | 0), j1 = Math.min(N - 1, ((f.z + R + half) / cell) | 0);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = -half + (i + 0.5) * cell - f.x, dz = -half + (j + 0.5) * cell - f.z;
      if (Math.abs(dx * f.c - dz * f.sn) < f.hw && Math.abs(dx * f.sn + dz * f.c) < f.hd) occ[j * N + i] = Math.max(occ[j * N + i], w);
    }
  }
  const a = soften(occ, N, N, 1), b = soften(occ, N, N, 4), d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { d[i * 4] = Math.min(255, a[i] * 255); d[i * 4 + 1] = Math.min(255, b[i] * 255); d[i * 4 + 3] = 255; }
  if (!floorTex) { floorTex = new THREE.DataTexture(d, N, N); floorTex.minFilter = floorTex.magFilter = THREE.LinearFilter; } else floorTex.image.data = d;
  floorTex.needsUpdate = true;
  return { tex: floorTex, box: [-half, -half, 1 / (2 * half), k] };
}
export function useFloor(f) { if (f) { ENV.uFloor.value = f.tex; ENV.uFloorBox.value.set(...f.box); } else ENV.uFloorBox.value.w = 0; }
