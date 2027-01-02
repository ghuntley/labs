// Instanced drawing of building pieces and the tables the shaders read.
import * as THREE from '../vendor/three.js';
import { STRIDE, REC, FREC, F_BIG } from './layout.js';

// One float texture holds every building record and every facade descriptor.
export class Store {
  constructor(rows = 16) { this.uniform = { value: null }; this.used = 0; this.alloc(rows); this.dirty = true; }
  alloc(rows) {
    const data = new Float32Array(256 * rows * 4); if (this.data) data.set(this.data);
    this.uniform.value?.dispose();
    const t = new THREE.DataTexture(data, 256, rows, THREE.RGBAFormat, THREE.FloatType);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
    this.data = data; this.rows = rows; this.uniform.value = t;
  }
  // Returns the first texel of a fresh run.
  take(n) { const at = this.used; this.used += n; if (this.used > this.rows * 256) { let r = this.rows * 2; while (this.used > r * 256) r *= 2; this.alloc(r); } return at; }
  flush() { if (this.dirty) { this.uniform.value.needsUpdate = true; this.dirty = false; } }
  dispose() { this.uniform.value.dispose(); }
}
// Slots handed out are texel offsets.
export class Table {
  constructor(rec, store = new Store()) { this.rec = rec; this.store = store; this.free = []; }
  get data() { return this.store.data; }
  get uniform() { return this.store.uniform; }
  set dirty(v) { this.store.dirty = v; }
  take() { return this.free.length ? this.free.pop() : this.store.take(this.rec); }
  give(i) { this.data.fill(0, i * 4, (i + this.rec) * 4); this.free.push(i); this.dirty = true; }
  at(i) { return i * 4; }
  flush() { this.store.flush(); }
  dispose() { this.store.dispose(); }
}
export const buildingTable = (n, s) => new Table(REC, s);
export const facadeTable = (n, s) => new Table(FREC, s);

export function templateGeometry(m) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(m.n, 3));
  g.setAttribute('aB', new THREE.Float32BufferAttribute(m.b, 3));
  g.setAttribute('aC', new THREE.Float32BufferAttribute(m.c, 3));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(m.k, 4));
  g.setIndex(m.nv > 65535 ? new THREE.Uint32BufferAttribute(m.i, 1) : new THREE.Uint16BufferAttribute(m.i, 1));
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e5, -1e5, -1e5), new THREE.Vector3(1e5, 1e5, 1e5));
  return g;
}

class Batch {
  constructor(set, tpl, variant) {
    this.tpl = tpl; this.cap = 0; this.n = 0;
    const src = tpl.geo, g = new THREE.InstancedBufferGeometry();
    for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
    g.setIndex(src.index); g.instanceCount = 0; g.boundingSphere = src.boundingSphere; g.boundingBox = src.boundingBox;
    this.geo = g;
    const M = set.mats[variant];
    this.mesh = new THREE.Mesh(g, M.mat);
    this.mesh.name = `city:${tpl.name}`;
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
    this.mesh.castShadow = !!set.shadows && tpl.shadow !== false; this.mesh.receiveShadow = !!set.shadows;
    if (M.depth) { this.mesh.customDepthMaterial = M.depth; this.mesh.customDistanceMaterial = M.dist; }
    this.mesh.userData.city = true; this.mesh.userData.noBatch = true;
    this.mesh.raycast = () => {};
    this.grow(tpl.cap || 64);
    set.root.add(this.mesh);
  }
  grow(cap) {
    const arr = new Float32Array(cap * STRIDE);
    if (this.arr) arr.set(this.arr.subarray(0, this.n * STRIDE));
    if (this.buf) this.geo.dispose(); // releases the old instance buffer; shared attributes re-upload
    this.buf = new THREE.InstancedInterleavedBuffer(arr, STRIDE, 1); this.buf.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < STRIDE / 4; i++) this.geo.setAttribute('i' + i, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4));
    this.arr = arr; this.cap = cap;
  }
  push(src, off, count) {
    if (this.n + count > this.cap) { let c = this.cap * 2; while (c < this.n + count) c *= 2; this.grow(c); }
    this.arr.set(src.subarray(off, off + count * STRIDE), this.n * STRIDE); this.n += count;
  }
  end() {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n > 0) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * STRIDE); this.buf.needsUpdate = true; }
  }
}

// Collects pieces per template while a building is generated.
export class PieceList {
  constructor() { this.by = new Map(); this.count = 0; }
  add(tpl, rec) {
    let a = this.by.get(tpl); if (!a) this.by.set(tpl, a = []);
    for (let i = 0; i < STRIDE; i++) a.push(rec[i]);
    this.count++;
  }
  freeze() { const out = []; for (const [tpl, a] of this.by) out.push({ tpl, data: new Float32Array(a), n: a.length / STRIDE }); return { parts: out, count: this.count }; }
}

export class BatchSet {
  constructor(root, templates, mats, shadows) {
    this.root = root; this.templates = templates; this.mats = mats; this.shadows = shadows; this.batches = new Map();
  }
  begin() { for (const b of this.batches.values()) b.n = 0; }
  // variant 1 is for a building changing style; only its large masses need cutting per pixel.
  add(list, variant = 0, slot = -1, layer = 0) {
    for (const p of list.parts) {
      const tpl = this.templates[p.tpl];
      if (variant && !tpl.cut) {
        if (!p.split) {
          const big = [], small = [];
          for (let i = 0; i < p.n; i++) (p.data[i * STRIDE + 8] & F_BIG ? big : small).push(i);
          const take = ix => { const d = new Float32Array(ix.length * STRIDE); ix.forEach((i, j) => d.set(p.data.subarray(i * STRIDE, (i + 1) * STRIDE), j * STRIDE)); return { data: d, n: ix.length }; };
          p.split = !big.length ? [{ data: p.data, n: p.n }, null] : !small.length ? [null, { data: p.data, n: p.n }] : [take(small), take(big)];
        }
        for (let v = 0; v < 2; v++) if (p.split[v]) this.put(p.tpl, tpl, v, p.split[v], slot, layer);
      } else this.put(p.tpl, tpl, tpl.cut ? 1 : 0, p, slot, layer);
    }
  }
  put(name, tpl, v, p, slot, layer) {
    const key = v ? name + '!' : name;
    let b = this.batches.get(key); if (!b) this.batches.set(key, b = new Batch(this, tpl, v));
    const o = b.n; b.push(p.data, 0, p.n);
    if (slot >= 0) for (let i = 0; i < p.n; i++) { const j = (o + i) * STRIDE; b.arr[j + 7] = slot; if (layer) b.arr[j + 8] += 32; }
  }
  end() { let n = 0, tris = 0, calls = 0; for (const b of this.batches.values()) { b.end(); n += b.n; if (b.n) { calls++; tris += b.n * b.tpl.tris; } } this.stats = { pieces: n, tris, calls }; }
  dispose() { for (const b of this.batches.values()) { b.mesh.removeFromParent(); b.geo.dispose(); } this.batches.clear(); }
}
