// Decals: stains, scuffs, signs and stencils laid over surfaces, merged into one mesh per scene.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { patch } from './shade.js';

const N = 5;
export const DECALS = Object.fromEntries('stain scorch dust oil drips cracks scuffs hazard arrow warn caution airlock n03 ares patch poster chart board notes grate tape ring exit o2 keepclear'.split(' ').map((k, i) => [k, i]));
const GLOSS = { oil: 0.25, stain: 0.6 };

let mat = null;
export async function loadDecals() {
  if (mat) return mat;
  const map = await tex('t/decals.webp');
  mat = patch(new THREE.MeshStandardMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), {
    key: 'decal', vpars: 'attribute vec2 dk; varying vec2 vDk;', vert: 'vDk = dk;', pars: 'varying vec2 vDk;',
    frag: (f) => f.replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb; diffuseColor.a *= vDk.x;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vDk.y;'),
  });
  return mat;
}

const _m = new THREE.Matrix4(), _t = new THREE.Matrix4(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color();

export class Decals {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.k = []; this.i = []; }
  // A decal centred at (x, y, z) facing +Z, turned by yaw then pitch. pitch -PI/2 lies on the floor.
  add(name, x, y, z, w, h = w, { yaw = 0, pitch = 0, roll = 0, tilt = 0, a = 1, col = 0xffffff, rough, ground, seg = 1 } = {}) {
    const id = DECALS[name]; if (id === undefined) throw new Error('no decal ' + name);
    const u0 = (id % N) / N, v0 = 1 - (((id / N) | 0) + 1) / N, e = 0.004, base = this.p.length / 3;
    _m.makeRotationFromEuler(_e.set(pitch, yaw, roll, 'YXZ')); if (tilt) _m.premultiply(_t.makeRotationZ(tilt)); _m.setPosition(x, y, z); _n.set(0, 0, 1).transformDirection(_m); _c.set(col);
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const s = i / seg, t = j / seg; _v.set((s - 0.5) * w, (t - 0.5) * h, 0).applyMatrix4(_m);
      if (ground) _v.y = ground(_v.x, _v.z) + y;
      this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.uv.push(u0 + e + s * (1 / N - 2 * e), v0 + e + t * (1 / N - 2 * e));
      this.c.push(_c.r, _c.g, _c.b); this.k.push(a, rough ?? GLOSS[name] ?? 0.75);
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const q = base + j * (seg + 1) + i; this.i.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1); }
    return this;
  }
  // A band of repeated cells, such as hazard tape. `part` crops each cell's height.
  strip(name, x, y, z, len, wid, o = {}) {
    const n = Math.max(1, Math.round(len / (wid * 2))), seg = len / n, yaw = o.yaw || 0, c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + (i + 0.5) * seg, k = this.uv.length;
      this.add(name, x + u * c, y, z - u * s, seg, wid, { ...o, pitch: -Math.PI / 2 });
      const v0 = this.uv[k + 1], f = wid / seg; for (const j of [5, 7]) this.uv[k + j] = v0 + (this.uv[k + j] - v0) * f;
    }
    return this;
  }
  floor(name, x, z, w, h = w, o = {}) { return this.add(name, x, o.y ?? 0.004, z, w, h, { ...o, pitch: -Math.PI / 2 }); }
  build(parent) {
    if (!this.i.length || !mat) return null;
    const g = new THREE.BufferGeometry(), A = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    A('position', this.p, 3); A('normal', this.n, 3); A('uv', this.uv, 2); A('color', this.c, 3); A('dk', this.k, 2); g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 2; parent?.add(m); return m;
  }
}
