// Draws many bodies: culls them against the view, picks a level of detail for each within a budget,
// and gathers those alike into one instanced draw.
import * as THREE from '../vendor/three.js';
import { TUNE as T } from './tuning.js';
import { clamp } from '../core/util.js';
import { pullTable, levelOf } from './pack.js';

const LENS = Math.tan(T.lensDeg * Math.PI / 360);
// How much nearer a long lens brings things.
export function lensScale(cam) {
  if (!cam?.fov) return 1;
  const a = cam.aspect || 1.78, fov = a < 1.3 ? cam.fov / (1 + (1.3 - a) * 0.75) : cam.fov;
  return clamp(Math.tan(fov * Math.PI / 360) / (cam.zoom || 1) / LENS, T.lensMin, T.lensMax);
}

export const STRIDE = 16; // four vec4 to an instance

class Batch {
  constructor(L, mat, cap, o = {}) {
    const g = this.g = new THREE.InstancedBufferGeometry();
    for (const k in L.attr) if (k !== 'index') g.setAttribute(k, L.attr[k]);
    if (L.attr.index) g.setIndex(L.attr.index); g.instanceCount = 0;
    this.size(cap);
    const m = this.mesh = new THREE.Mesh(g, mat);
    m.frustumCulled = false; m.visible = false; m.name = 'crowd-batch';
    m.castShadow = !!o.cast; m.receiveShadow = !!o.receive;
    Object.assign(m.userData, { noBake: true, noContact: true, noBatch: true, dynamic: true, crowd: true, velocity: o.velocity || false });
    if (o.depth) { m.customDepthMaterial = o.depth; m.customDistanceMaterial = o.dist; }
    this.n = 0; this.tris = L.tris;
  }
  size(cap) {
    const old = this.buf; this.cap = cap;
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * STRIDE), STRIDE, 1).setUsage(THREE.DynamicDrawUsage);
    if (old) { this.buf.array.set(old.array); this.release(); this.bind(); }
    ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => this.g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
  }
  // Lets go of this batch's own buffer and leaves the shared vertices alone.
  release() { this.held = { ...this.g.attributes, index: this.g.index }; for (const k in this.g.attributes) if (!this.g.attributes[k].isInterleavedBufferAttribute) this.g.deleteAttribute(k); this.g.setIndex(null); this.g.dispose(); }
  bind() { for (const k in this.held) if (k === 'index') this.g.setIndex(this.held[k]); else if (!this.held[k].isInterleavedBufferAttribute) this.g.setAttribute(k, this.held[k]); }
  push(src, i, fade) {
    if (this.n >= this.cap) this.size(this.cap * 2);
    const a = this.buf.array, o = this.n++ * STRIDE, s = i * STRIDE;
    for (let k = 0; k < STRIDE; k++) a[o + k] = src[s + k];
    a[o + 6] = fade;
  }
  flush() {
    this.g.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * STRIDE); this.buf.needsUpdate = true; }
  }
  dispose() { this.release(); this.mesh.removeFromParent(); }
}

// Chooses levels of detail. `dist[i]` apparent distance, `order` indices nearest first.
// spec: { at: [m, m, m] where each finer level ends, max: [count per level], tris: budget, cost: [tris per level], first }
// Returns nothing; fills out[i].
export function chooseLods(order, count, dist, prev, spec, out, cost) {
  const L = spec.cost.length, used = new Array(L).fill(0); let spent = 0;
  // what the rest would cost at the coarsest level is held back
  let rest = 0; for (let k = 0; k < count; k++) rest += cost ? cost(order[k], L - 1) : spec.cost[L - 1];
  for (let k = 0; k < count; k++) {
    const i = order[k], d = dist[i], was = prev ? prev[i] : -1;
    let l = spec.first || 0;
    while (l < L - 1) {
      // a little stickiness keeps bodies on the border from flickering
      const edge = spec.at[l] * (was < 0 ? 1 : was <= l ? 1 + T.lodStick : 1 - T.lodStick);
      if (d < edge) break; l++;
    }
    const c0 = cost ? cost(i, L - 1) : spec.cost[L - 1]; rest -= c0;
    let c = cost ? cost(i, l) : spec.cost[l];
    while (l < L - 1 && (used[l] >= (spec.max[l] ?? Infinity) || spent + c + rest > spec.tris)) { l++; c = cost ? cost(i, l) : spec.cost[l]; }
    used[l]++; spent += c; out[i] = l;
  }
  return spent;
}

const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _s = new THREE.Sphere(), _c = new THREE.Vector3(), _f = new THREE.Vector3();

export class Swarm {
  // o: { n, fig: Uint8Array of figure per instance, spec, material(lod, fade) , shadow: { lod, max, reach, material }, fade, radius }
  constructor(R, P, o) {
    this.R = R; this.P = P; this.o = o; this.n = o.n; this.fig = o.fig; this.spec = o.spec;
    this.root = new THREE.Group(); this.root.name = 'crowd';
    Object.assign(this.root.userData, { noBake: true, noContact: true, dynamic: true });
    this.data = new Float32Array(o.n * STRIDE);
    this.lod = new Int8Array(o.n).fill(-1); this.want = new Int8Array(o.n); this.from = new Int8Array(o.n).fill(-1); this.fade = new Float32Array(o.n);
    this.dist = new Float32Array(o.n); this.order = new Int32Array(o.n); this.hide = new Uint8Array(o.n); this.seen = new Uint8Array(o.n);
    this.batches = new Map(); this.mats = new Map(); this.frustum = new THREE.Frustum();
    this.per = P.figs.map((_, i) => { let c = 0; for (let k = 0; k < o.n; k++) if (o.fig[k] === i) c++; return c; });
    this.fading = !!o.fade; this.last = new THREE.Vector3(1e9, 0, 0); this.lastF = new THREE.Vector3(); this.stats = { drawn: 0, tris: 0, calls: 0, lods: [] };
    this.count = 0; this.radius = o.radius || 1.3;
    this.cost = (i, l) => this.level(this.fig[i], l).tris;
  }
  level(f, l) { return levelOf(this.P.figs[f], l); }
  mat(kind, l) {
    const key = this.o.matKey ? this.o.matKey(kind, l) : kind + l;
    let m = this.mats.get(key); if (!m) this.mats.set(key, (m = this.o.material(kind, l))); return m;
  }
  pulled(l, kind) { return this.o.pullFrom != null && l >= this.o.pullFrom; }
  batch(f, l, kind) {
    const pull = this.pulled(l, kind), key = (pull ? 4096 : f * 64) + l * 4 + (kind === 'o' ? 0 : kind === 'f' ? 1 : 2); let b = this.batches.get(key);
    if (!b) {
      const lim = kind === 's' ? this.o.shadow.max : (this.spec.max[l] ?? Infinity) * (kind === 'f' ? 2 : 1);
      const cap = Math.max(1, Math.min(pull ? this.n : this.per[f], lim + (kind === 's' ? 0 : 8)));
      const L = pull ? pullTable(this.P, l) : this.level(f, l);
      let mat;
      if (pull) { const mk = `p${l}${kind}`; mat = this.mats.get(mk); if (!mat) this.mats.set(mk, (mat = this.o.material(kind, l, L))); } else mat = this.mat(kind, l);
      b = new Batch(L, mat, cap, { cast: kind === 's', receive: kind !== 's' && (this.R.q?.shadows ?? 0) > 0, velocity: kind === 's' ? false : this.o.velocity });
      this.batches.set(key, b); this.root.add(b.mesh);
    }
    return b;
  }

  // Finds who is in view and how finely to draw them. Returns true when anything changed.
  update(cam, dt) {
    const D = this.data, n = this.n;
    this.root.updateWorldMatrix(true, false);
    _inv.copy(this.root.matrixWorld).invert();
    _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(this.root.matrixWorld);
    this.frustum.setFromProjectionMatrix(_m);
    _c.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(_inv);
    _f.set(0, 0, -1).transformDirection(cam.matrixWorld).transformDirection(_inv);
    const cut = _c.distanceToSquared(this.last) > T.cutM * T.cutM || _f.dot(this.lastF) < 0.8;
    this.last.copy(_c); this.lastF.copy(_f); this.eye = (this.eye || new THREE.Vector3()).copy(_c);
    const k = lensScale(cam), r = this.radius, sh = this.o.shadow;
    let c = 0;
    for (let i = 0; i < n; i++) {
      const o = i * STRIDE; this.seen[i] = 0;
      if (this.hide[i]) continue;
      _s.center.set(D[o], D[o + 1] + 0.95 * D[o + 5], D[o + 2]); _s.radius = r * D[o + 5] + T.cullPadM;
      const d = _s.center.distanceTo(_c); this.dist[i] = d * k;
      if (d > (this.spec.far || 1e9)) continue;
      if (!this.frustum.intersectsSphere(_s)) { if (sh && d < sh.reach) this.seen[i] = 2; continue; }
      this.seen[i] = 1; this.order[c++] = i;
    }
    const ord = this.order.subarray(0, c), dist = this.dist;
    ord.sort((a, b) => dist[a] - dist[b]);
    chooseLods(ord, c, dist, cut ? null : this.lod, this.spec, this.want, this.cost);
    this.count = c; this.cut = cut;
    for (const b of this.batches.values()) b.n = 0;
    const st = this.stats; st.drawn = c; st.tris = 0; st.calls = 0; st.lods.length = 0;
    const step = this.fading && !cut ? dt / T.lodFadeSec : 1;
    for (let i = 0; i < n; i++) if (this.seen[i] !== 1) { this.lod[i] = -1; this.from[i] = -1; }
    for (let j = 0; j < c; j++) {
      const i = ord[j], w = this.want[i], f = this.fig[i];
      if (this.lod[i] < 0 || cut || !this.fading) { this.lod[i] = w; this.from[i] = -1; }
      else if (this.from[i] < 0 && w !== this.lod[i]) { this.from[i] = this.lod[i]; this.lod[i] = w; this.fade[i] = 0; }
      st.lods[this.lod[i]] = (st.lods[this.lod[i]] || 0) + 1;
      if (this.from[i] >= 0) {
        this.fade[i] += step;
        if (this.fade[i] >= 1) this.from[i] = -1;
        else {
          const a = clamp(this.fade[i], 0.02, 0.98);
          this.batch(f, this.lod[i], 'f').push(D, i, a); this.batch(f, this.from[i], 'f').push(D, i, -a);
          continue;
        }
      }
      this.batch(f, this.lod[i], 'o').push(D, i, 0);
    }
    if (sh && sh.max > 0) {
      let s = 0;
      for (let j = 0; j < c && s < sh.max; j++) { const i = ord[j]; if (dist[i] / k > sh.reach) continue; this.batch(this.fig[i], sh.lod, 's').push(D, i, 0); s++; }
      for (let i = 0; i < n && s < sh.max; i++) if (this.seen[i] === 2) { this.batch(this.fig[i], sh.lod, 's').push(D, i, 0); s++; }
    }
    for (const b of this.batches.values()) { b.flush(); if (b.n && !b.mesh.castShadow) { st.calls++; st.tris += b.n * b.tris; } }
    return true;
  }

  dispose() {
    for (const b of this.batches.values()) b.dispose();
    for (const m of this.mats.values()) m.dispose();
    this.batches.clear(); this.mats.clear(); this.root.removeFromParent();
  }
}
