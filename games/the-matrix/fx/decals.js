// Persistent surface marks in one ring-buffered mesh: bullet holes, cracks, scorch, blood, spall.
import * as THREE from '../vendor/three.module.min.js';
import { DECAL } from './textures.js';
import { patch } from './materials.js';
import { color, basis, SURF, surfaceOf } from './util.js';

const ALIAS = { hole: 'hole_concrete', bullet: 'hole_concrete', bullet_hole: 'hole_concrete', ground_crack: 'crack', cracks: 'crack', burn: 'scorch', scorch_mark: 'scorch', pool: 'blood_pool', bloodpool: 'blood_pool', splatter: 'blood', chip: 'spall', damage: 'spall', goo: 'wet', puddle: 'wet', oil: 'wet', glass: 'hole_glass', glass_crack: 'hole_glass' };
const DEF = {
  hole_concrete: [0.16, [1, 1, 1]], hole_stone: [0.2, [1, 1, 1]], hole_plaster: [0.18, [1, 1, 1]], hole_wood: [0.14, [1, 1, 1]], hole_metal: [0.08, [1, 1, 1]],
  hole_glass: [0.4, [1, 1, 1]], hole_tile: [0.2, [1, 1, 1]], hole_soft: [0.08, [1, 1, 1]], hole_dirt: [0.2, [1, 1, 1]],
  blood: [0.6, [0.16, 0.004, 0.004]], blood_dir: [0.8, [0.16, 0.004, 0.004]], blood_pool: [1.1, [0.1, 0.002, 0.003]],
  scorch: [3, [1, 1, 1]], crack: [3, [1, 1, 1]], spall: [0.5, [0.6, 0.6, 0.6]], wet: [0.8, [0.03, 0.03, 0.03]],
};

export function decalKind(kind) {
  if (DECAL[kind] !== undefined) return kind;
  if (ALIAS[kind]) return ALIAS[kind];
  const s = SURF[surfaceOf(kind, '')]; return s ? s.hole : 'hole_concrete';
}

export class Decals {
  constructor(ctx, max) {
    this.ctx = ctx; this.max = max; this.n = 0; this.head = 0; this.items = new Array(max).fill(null); this.growing = new Set();
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 12); this.nor = new Float32Array(max * 12); this.uv = new Float32Array(max * 8); this.col = new Float32Array(max * 16); this.tan = new Float32Array(max * 12);
    const idx = new Uint16Array(max * 6); for (let i = 0; i < max; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    const A = (n, a, s) => { const at = new THREE.BufferAttribute(a, s); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, at); return at; };
    A('position', this.pos, 3); A('normal', this.nor, 3); A('uv', this.uv, 2); A('aCol', this.col, 4); A('aTan', this.tan, 3);
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
    const m = new THREE.MeshStandardMaterial({ map: ctx.tex.decals, transparent: true, depthWrite: false, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    patch(m, 'decal', sh => {
      sh.uniforms.uDecN = { value: ctx.tex.decalsN };
      sh.vertexShader = 'attribute vec4 aCol; attribute vec3 aTan; varying vec4 vDC; varying vec3 vDT;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDC = aCol; vDT = normalize(normalMatrix * aTan);');
      sh.fragmentShader = 'uniform sampler2D uDecN; varying vec4 vDC; varying vec3 vDT;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor *= vDC; vec3 dn = texture2D(uDecN, vMapUv).xyz;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = dn.z;')
        .replace('#include <normal_fragment_maps>', `{ vec2 nxy = dn.xy * 2.0 - 1.0; vec3 T = normalize(vDT - normal * dot(vDT, normal)); vec3 B = cross(normal, T);
          normal = normalize(T * nxy.x + B * nxy.y + normal * sqrt(max(0.05, 1.0 - dot(nxy, nxy)))); }`);
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.receiveShadow = true; this.mesh.name = 'fx:decals';
    this.mesh.userData.fx = true; this.mesh.userData.reactive = false; this.mesh.userData.noAO = true; this.mesh.visible = false;
    ctx.group.add(this.mesh);
  }
  get count() { let n = 0; for (const i of this.items) if (i) n++; return n; }

  // o: {size (full width, m), color, opacity, rot, grow (seconds), aspect, owner, dir}
  add(kind, pos, normal, o = {}) {
    if (!this.ctx.on('decals') || !pos) return null;
    const k = decalKind(kind); if (!k) return null;
    const [ds, dc] = DEF[k], r = this.ctx.rng, n = normal || [0, 1, 0];
    const size = (o.size ?? ds) * (o.scale ?? 1), c = o.color != null ? color(o.color) : dc;
    const [tx, ty, tz, bx, by, bz] = basis(n, [0, 0, 0, 0, 0, 0]);
    let rot = o.rot ?? r() * 6.283;
    if (o.dir && o.rot == null) rot = Math.atan2(o.dir[0] * bx + o.dir[1] * by + o.dir[2] * bz, o.dir[0] * tx + o.dir[1] * ty + o.dir[2] * tz);
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const i = this.head; this.head = (this.head + 1) % this.max; this.n = Math.min(this.max, this.n + 1);
    const lift = 0.004 + (i % 8) * 0.0006;
    const it = { i, k, p: [pos[0] + n[0] * lift, pos[1] + n[1] * lift, pos[2] + n[2] * lift], n: [...n], t: [tx * cs + bx * sn, ty * cs + by * sn, tz * cs + bz * sn], b: [bx * cs - tx * sn, by * cs - ty * sn, bz * cs - tz * sn],
      w: size / 2, h: size / 2 * (o.aspect || 1), c, a: o.opacity ?? 1, owner: o.owner || null, g: o.grow ? 0 : 1, grow: o.grow || 0, persist: !!o.persist };
    if (this.items[i]) this.growing.delete(this.items[i]);
    this.items[i] = it; if (it.grow) this.growing.add(it);
    this.write(it); this.dirty = true;
    return { remove: () => { if (this.items[i] === it) this.erase(i); } };
  }
  write(it) {
    const i = it.i, [gc, gr] = this.ctx.tex.decGrid, f = DECAL[it.k] % (gc * gr), u0 = (f % gc) / gc, v0 = Math.floor(f / gc) / gr, e = 0.004;
    const s = it.grow ? 0.15 + 0.85 * (1 - (1 - it.g) ** 3) : 1;
    const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let v = 0; v < 4; v++) {
      const [x, y] = C[v], o = i * 4 + v;
      for (let j = 0; j < 3; j++) { this.pos[o * 3 + j] = it.p[j] + (it.t[j] * x * it.w + it.b[j] * y * it.h) * s; this.nor[o * 3 + j] = it.n[j]; this.tan[o * 3 + j] = it.t[j]; }
      this.uv[o * 2] = u0 + (e + (x * 0.5 + 0.5) * (1 - 2 * e)) / gc; this.uv[o * 2 + 1] = v0 + (e + (0.5 - y * 0.5) * (1 - 2 * e)) / gr;
      this.col.set([it.c[0], it.c[1], it.c[2], it.a], o * 4);
    }
  }
  erase(i) { const it = this.items[i]; if (!it) return; this.growing.delete(it); this.items[i] = null; this.pos.fill(0, i * 12, i * 12 + 12); this.dirty = true; }
  removeOwner(o) { for (let i = 0; i < this.max; i++) if (this.items[i]?.owner === o) this.erase(i); }
  removeNear(p, r) { for (let i = 0; i < this.max; i++) { const it = this.items[i]; if (it && Math.hypot(it.p[0] - p[0], it.p[1] - p[1], it.p[2] - p[2]) < r) this.erase(i); } }
  update(dt) {
    for (const it of this.growing) { it.g = Math.min(1, it.g + dt / it.grow); this.write(it); this.dirty = true; if (it.g >= 1) this.growing.delete(it); }
    if (this.dirty) { this.dirty = false; for (const k in this.geo.attributes) this.geo.attributes[k].needsUpdate = true; this.geo.setDrawRange(0, this.n * 6); this.mesh.visible = this.n > 0; }
  }
  clear(all) {
    let keep = false;
    for (let i = 0; i < this.max; i++) { const it = this.items[i]; if (!it) continue; if (it.persist && !all) keep = true; else this.erase(i); }
    if (!keep) { this.n = this.head = 0; this.geo.setDrawRange(0, 0); this.mesh.visible = false; }
    this.dirty = true;
  }
}
