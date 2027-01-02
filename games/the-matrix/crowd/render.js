// Draws every crowd in the scene: culling, level of detail, pose evaluation and batching.
// All bodies share one vertex store and a handful of draw calls.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';
import { Skeleton, newPose } from './rig.js';
import { bodyMaterial, bodyVelocity, LOOK, ROW, ROW_W, SLOT_BITS, GEO_W } from './shaders.js';
import { lumOf } from './kinds.js';
import { express } from './face.js';
import { Spacing } from './space.js';

const _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _s = new THREE.Sphere(), _s2 = new THREE.Sphere(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const STRIDE = ROW_W * 4;

export function tag(o, name) {
  o.name = name; o.frustumCulled = false; o.matrixAutoUpdate = false; o.visible = false;
  Object.assign(o.userData, { noGI: true, noAO: true, character: true, keepGpu: true, contact: false, pom: false });
  return o;
}

/** Vertex data of every loaded body, two RGBA32UI texels per vertex. */
export class GeoStore {
  constructor(U) { this.U = U; this.used = 0; this.map = new Map(); this.alloc(GEO_W * 32); }
  alloc(n) {
    const d = new Uint32Array(n * 8); if (this.data) d.set(this.data);
    this.tex?.dispose(); this.data = d; this.cap = n;
    const t = this.tex = new THREE.DataTexture(d, GEO_W * 2, n / GEO_W, THREE.RGBAIntegerFormat, THREE.UnsignedIntType);
    t.internalFormat = 'RGBA32UI'; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
    this.U.tGeo.value = t;
  }
  add(b) {
    let base = this.map.get(b); if (base !== undefined) return base;
    const n = b.vb.byteLength / 24;
    if (this.used + n > this.cap) { let c = this.cap * 2; while (c < this.used + n) c *= 2; this.alloc(c); }
    const src = new Uint32Array(b.vb.buffer, b.vb.byteOffset, n * 6), d = this.data; base = this.used;
    const f = b.fb ? new Uint32Array(b.fb.buffer, b.fb.byteOffset, n * 2) : null;
    for (let i = 0; i < n; i++) { const s = i * 6, o = (base + i) * 8; for (let k = 0; k < 6; k++) d[o + k] = src[s + k]; d[o + 6] = f ? f[i * 2] : 0; d[o + 7] = f ? f[i * 2 + 1] : 0; }
    this.used += n; this.map.set(b, base); this.tex.needsUpdate = true;
    return base;
  }
  reset() { this.used = 0; this.map.clear(); }
  dispose() { this.tex.dispose(); }
}

/** One draw call whose index list is gathered each frame from the bodies in view. */
export class Batch {
  constructor(mat, name, cap = 30000) {
    this.g = new THREE.BufferGeometry(); this.g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.mesh = tag(new THREE.Mesh(this.g, mat), name); this.mesh.receiveShadow = true;
    this.alloc(cap); this.n = 0; this.items = []; this.count = 0; this.sig = []; this.drawn = 0;
  }
  alloc(cap) {
    if (this.idx) this.g.dispose();
    this.cap = cap; this.idx = new THREE.BufferAttribute(new Uint32Array(cap), 1).setUsage(THREE.DynamicDrawUsage); this.g.setIndex(this.idx);
    this.sig = [];
  }
  begin() { this.n = 0; this.count = 0; }
  push(ib, start, len, slot, head = 0) {
    const k = this.count++ * 4, I = this.items; I[k] = ib; I[k + 1] = start; I[k + 2] = len; I[k + 3] = (slot * 2 + head) * (1 << SLOT_BITS); this.n += len;
  }
  flush() {
    this.drawn = this.n; this.mesh.visible = this.n > 0;
    if (!this.n) { this.sig.length = 0; return; }
    if (this.n > this.cap) { let c = this.cap * 2; while (c < this.n) c *= 2; this.alloc(c); }
    const I = this.items, S = this.sig, m = this.count * 4;
    let same = S.length === m;
    if (same) for (let i = 0; i < m; i++) if (S[i] !== I[i]) { same = false; break; }
    if (same) return;
    S.length = m; const out = this.idx.array; let o = 0;
    for (let k = 0; k < m; k += 4) {
      const ib = I[k], s = I[k + 1], e = s + I[k + 2], base = I[k + 3];
      S[k] = ib; S[k + 1] = s; S[k + 2] = I[k + 2]; S[k + 3] = base;
      for (let i = s; i < e; i++) out[o++] = base + ib[i];
    }
    this.idx.clearUpdateRanges(); this.idx.addUpdateRange(0, this.n); this.idx.needsUpdate = true;
    this.g.setDrawRange(0, this.n);
  }
  dispose() { this.mesh.removeFromParent(); this.g.dispose(); }
}

/** Per-person dye for the pose row: the colour wanted, and the luminance of the garment photographed. */
export function dye(out, at, target, mean) {
  if (!target) { out[at] = out[at + 1] = out[at + 2] = out[at + 3] = 0; return; }
  const s = target[3] ?? 1;
  for (let c = 0; c < 3; c++) out[at + c] = Math.max(0.008, mean[c] + (target[c] - mean[c]) * s);
  out[at + 3] = Math.max(lumOf(mean), 0.004);
}

export class CrowdRenderer {
  constructor(R, lib, tier) {
    this.R = R; this.lib = lib; this.tier = tier;
    this.root = new THREE.Group(); this.root.name = 'crowd-render'; this.root.userData.character = true; this.root.matrixAutoUpdate = false;
    this.cap = 0; this.free = []; this.grow(64);
    this.U = { ...lib.U, tPose: { value: this.tex }, tGeo: { value: null }, cLook: { value: new THREE.Vector4(0, 1, 0, 1) }, cBack: { value: new THREE.Vector4(0, 0, 0, 0) }, cBackDir: { value: new THREE.Vector3(0, 0.5, -1) } };
    this.geo = new GeoStore(this.U);
    const near = tier.bones, far = Math.min(tier.bones, 2), farMaps = tier.detail >= 3 && tier.name !== 'handheld' ? 1 : 0;
    const own = tier.detail >= 2, fine = tier.detail >= 3 && tier.name !== 'handheld', CU = { ...this.U, ...lib.CU };
    const B = this.B = {
      near: new Batch(bodyMaterial(this.U, { bones: near, maps: tier.maps, own, fine }), 'crowd-near', 120000),
      far: new Batch(bodyMaterial(this.U, { bones: far, maps: farMaps }), 'crowd-far', 120000),
      cards: new Batch(bodyMaterial(CU, { bones: Math.min(near, 2), cards: true, own }), 'crowd-hair'),
    };
    if (tier.fade) { B.fnear = new Batch(bodyMaterial(this.U, { bones: Math.min(near, 3), maps: tier.maps, fade: true, own }), 'crowd-fade'); B.fcards = new Batch(bodyMaterial(CU, { bones: 2, cards: true, fade: true, own }), 'crowd-hair-fade'); }
    if (tier.shadow) {
      const hide = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
      B.shadow = new Batch(hide, 'crowd-shadow', 60000); B.shadow.mesh.castShadow = true; B.shadow.mesh.receiveShadow = false;
      B.shadow.mesh.customDepthMaterial = bodyMaterial(this.U, { bones: 2, depth: true });
    }
    this.batches = Object.values(B); for (const b of this.batches) this.root.add(b.mesh);
    // last frame's poses, for motion vectors under temporal antialiasing
    if (R.q?.taa && R.renderer) {
      this.prevU = { value: null };
      const vn = bodyVelocity(this.U, near, this.prevU), vf = bodyVelocity(this.U, far, this.prevU), vc = bodyVelocity(this.U, Math.min(near, 2), this.prevU);
      B.near.mesh.userData.velocity = vn; B.far.mesh.userData.velocity = vf; B.cards.mesh.userData.velocity = vc;
      if (B.fnear) { B.fnear.mesh.userData.velocity = bodyVelocity(this.U, Math.min(near, 3), this.prevU); B.fcards.mesh.userData.velocity = vc; }
    }
    this.skel = {}; this.pose = newPose(); this.list = []; this.shade = []; this.frame = 0; this.time = 0; this.owner = [];
    this.stats = { people: 0, drawn: 0, lod: [0, 0, 0, 0], tris: 0, calls: 0, casters: 0, ms: 0 };
    this.extras = []; // props, impostors, grounding: {begin(), add(p, row, level, fade), end(), dispose()}
  }
  grow(n) {
    let cap = Math.max(64, this.cap); while (cap < n) cap *= 2;
    const d = new Float32Array(cap * STRIDE); if (this.data) d.set(this.data);
    for (let i = cap - 1; i >= this.cap; i--) this.free.push(i);
    this.tex?.dispose(); this.data = d; this.cap = cap;
    this.prev?.dispose(); this.prev = null;
    this.tex = new THREE.DataTexture(d, ROW_W, cap, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    if (this.U) this.U.tPose.value = this.tex;
  }
  // Rows stay with a person while they are drawn, so an unchanged view reuses last frame's indices.
  row(p) {
    if (p.row !== undefined && this.owner[p.row] === p) return p.row;
    if (!this.free.length) this.grow(this.cap * 2);
    p.row = this.free.pop(); this.owner[p.row] = p; p.cacheOk = false; p.newRow = true; return p.row;
  }
  release() {
    for (let i = 0; i < this.cap; i++) { const p = this.owner[i]; if (p && p.rowF !== this.frame) { this.owner[i] = null; p.row = undefined; this.free.push(i); } }
  }

  emit(p, l, k, fade) {
    const b = p.body, h = p.hd, L = b.lods[l], H = h.lods[l], at = p.row * STRIDE + (ROW + 6) * 4, slot = p.row * 2 + k, B = this.B;
    this.data[at + k * 2] = this.geo.add(b); this.data[at + k * 2 + 1] = fade; this.data[at + 4 + k] = this.geo.add(h);
    const f = fade !== 0 && B.fnear, to = f ? B.fnear : l < 2 ? B.near : B.far;
    to.push(b.ib, L[0], L[1], slot); to.push(h.ib, H[0], H[1], slot, 1);
    if (H[2] && h.card >= 0) (f ? B.fcards : B.cards).push(h.ib, H[0] + H[1], H[2], slot, 1);
  }

  attach() { if (this.R.scene && this.root.parent !== this.R.scene) this.R.scene.add(this.root); }

  draw(crowds, camera, dt, cut) {
    const t0 = performance.now(), T = this.tier, st = this.stats;
    this.attach(); this.frame++; this.time += dt;
    camera.updateMatrixWorld();
    _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _f.setFromProjectionMatrix(_m);
    const cam = _v.setFromMatrixPosition(camera.matrixWorld);
    const zoom = camera.isPerspectiveCamera ? Math.tan(camera.fov * Math.PI / 360) / Math.tan(25 * Math.PI / 180) : 1;
    const zk = Math.max(0.35, Math.min(1.6, zoom));
    const list = this.list, shade = this.shade; list.length = shade.length = 0;
    let total = 0;
    const imp = this.impostors, shared = this.shared ||= []; shared.length = 0;
    for (const C of crowds) {
      C.on = C.live(); if (!C.on) continue;
      C.syncWorld();
      if (C.o.space ?? C.compat?.space) shared.push(C);
    }
    if (shared.length) (this.spacing ||= new Spacing()).apply(shared, cam.x, cam.z, dt, cut);
    for (const C of crowds) {
      if (!C.on) continue;
      const far = C.o.far ?? T.far, lens = C.lens, bias = 1 / (C.o.detail || 1);
      for (const p of C.people) {
        p.cast = false;
        if (!p.vis || p.y < -400 || p.alpha <= 0 || !p.body?.ok || !p.hd?.ok) continue;
        total++;
        const x = p.wx, y = p.wy, z = p.wz, dx = x - cam.x, dy = y + 1 - cam.y, dz = z - cam.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        p.d = d;
        if (d > far || (lens > 0 && Math.abs(dy) < 1.6 && dx * dx + dz * dz < lens * lens)) { p.lod = -1; continue; }
        _s.center.set(x, y + 0.9 * p.s, z); _s.radius = TUNE.cullRadiusM * p.s;
        if (C.shadow && d < T.shadow && (d < 10 || _f.intersectsSphere(_s2.set(_s.center, 5)))) { p.cast = true; shade.push(p); }
        if (C.cull && !_f.intersectsSphere(_s)) { p.lod = -1; continue; }
        p.zd = d * zk * bias;
        // people already on a finer level are favoured slightly, so budgets do not flicker
        p.key = p.zd * (p.lod >= 0 && p.lod < 3 ? 1 - TUNE.hysteresis : 1);
        // and those just outside the frame give way to those in it
        if (C.cull && d < 12 && !_f.intersectsSphere(_s2.set(_s.center, 0.45 * p.s)) && !_f.intersectsSphere(_s2.set(_v2.set(x, y + 1.55 * p.s, z), 0.3 * p.s))) p.key = p.key * 3 + 2;
        list.push(p);
      }
    }
    list.sort((a, b) => a.key - b.key);
    this.untwin(list, cut);
    const cnt = [0, 0, 0, 0];
    for (const p of list) {
      let l;
      if (p.forceLod != null) l = p.forceLod;
      else {
        l = p.zd < T.lod[0] ? 0 : p.zd < T.lod[1] ? 1 : p.zd < T.lod[2] ? 2 : 3;
        if (p.lod >= 0 && p.lod < l && p.zd < T.lod[p.lod] * (1 + TUNE.hysteresis)) l = p.lod;
        while (l < 3 && cnt[l] >= T.max[l]) l++;
      }
      if (l === 3 && !(imp && imp.ready(p))) { if (cnt[2] < T.max[2] * 1.5) l = 2; else { p.lod = -1; p.skip = true; continue; } }
      p.skip = false; cnt[l]++;
      if (l !== p.lod) {
        if (p.lod >= 0 && T.fade && !cut && !p.snapLod && p.forceLod == null) { p.from = p.lod; p.fadeT = 0; } else p.from = -1;
        p.lod = l;
      }
      p.snapLod = false;
    }
    if (shade.length > T.casters) { shade.sort((a, b) => a.d - b.d); for (let i = T.casters; i < shade.length; i++) shade[i].cast = false; shade.length = T.casters; }
    if (list.length + shade.length > this.cap) this.grow(list.length + shade.length);

    for (const b of this.batches) b.begin();
    for (const e of this.extras) e.begin(this, camera);
    const keep = this.prevU && this.R.taa !== null;
    if (keep) {
      if (!this.prev) { this.prev = new THREE.DataTexture(new Float32Array(this.data.length), ROW_W, this.cap, THREE.RGBAFormat, THREE.FloatType); this.prev.needsUpdate = true; this.prevU.value = this.prev; }
      if (dt > 0 || cut) this.prev.image.data.set(this.data.subarray(0, (this.top || 0) * STRIDE));
    }
    let top = 0;
    for (const p of list) {
      if (p.skip) continue;
      if (p.from >= 0) { p.fadeT += dt / TUNE.fadeSec; if (p.fadeT >= 1 || cut) p.from = -1; }
      const fIn = p.from >= 0 ? Math.max(0.02, p.fadeT) : p.alpha < 1 && T.fade ? Math.max(0.02, p.alpha) : 0;
      if (p.lod < 3 || (p.from >= 0 && p.from < 3)) {
        const row = this.row(p); p.rowF = this.frame; if (row >= top) top = row + 1;
        this.writePose(p, row, p.from >= 0 ? Math.min(p.lod, p.from) : p.lod);
        if (keep && (p.newRow || cut)) { this.prev.image.data.set(this.data.subarray(row * STRIDE, row * STRIDE + 288), row * STRIDE); this.fresh = true; }
        p.newRow = false;
        if (p.lod < 3) this.emit(p, p.lod, 0, fIn);
        if (p.from >= 0 && p.from < 3) this.emit(p, p.from, 1, -Math.max(0.02, 1 - p.fadeT));
        for (const e of this.extras) e.add(p, row, p.lod, fIn);
      } else for (const e of this.extras) e.add(p, -1, p.lod, fIn);
    }
    for (const p of shade) {
      if (p.rowF !== this.frame) { const row = this.row(p); p.rowF = this.frame; if (row >= top) top = row + 1; this.writePose(p, row, 2); }
      const at = p.row * STRIDE + (ROW + 6) * 4, l = p.d < 7 && T.detail >= 3 ? 2 : 3, L = p.body.lods[l], H = p.hd.lods[l];
      this.data[at] = this.geo.add(p.body); this.data[at + 4] = this.geo.add(p.hd);
      this.B.shadow.push(p.body.ib, L[0], L[1], p.row * 2); this.B.shadow.push(p.hd.ib, H[0], H[1], p.row * 2, 1);
    }
    this.release();
    st.calls = 0; st.tris = 0;
    for (const e of this.extras) e.end(this);
    for (const b of this.batches) { b.flush(); if (b.drawn) { st.calls++; if (b !== this.B.shadow) st.tris += b.drawn / 3; } }
    if (top) { this.upload(top, this.tex, this.data); if (keep && (dt > 0 || cut || this.fresh)) this.upload(top, this.prev, this.prev.image.data); }
    this.fresh = false;
    this.top = top;
    st.people = total; st.drawn = cnt[0] + cnt[1] + cnt[2] + cnt[3]; st.lod = cnt; st.casters = shade.length; st.ms = performance.now() - t0;
  }

  upload(rows, tex, data) {
    const r = this.R.renderer; if (!r) return;
    const t = tex.userData.up && r.properties.get(tex).__webglTexture;
    if (!t) { tex.needsUpdate = true; r.initTexture(tex); tex.userData.up = true; return; }
    const gl = r.getContext(), S = r.state;
    S.bindTexture(gl.TEXTURE_2D, t);
    S.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); S.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); S.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROW_W, rows, gl.RGBA, gl.FLOAT, data, 0);
    S.unbindTexture();
  }
  writePose(p, row, level) {
    const rig = p.anim.rig, S = this.skel[rig.sex] ||= new Skeleton(rig), D = this.data, at = row * STRIDE;
    // distant people are re-posed less often, and carried along by their root in between
    const every = level === 0 ? 1 : Math.max(1, Math.round(60 / this.tier.poseHz)) * (level >= 2 ? 2 : 1);
    if (every > 1 && p.cacheOk && (this.frame + p.i) % every !== 0) {
      const dx = p.wx - p.cx, dy = p.wy - p.cy, dz = p.wz - p.cz;
      if (dx || dy || dz) { for (let i = at; i < at + 288; i += 12) { D[i + 3] += dx; D[i + 7] += dy; D[i + 11] += dz; } p.cx = p.wx; p.cy = p.wy; p.cz = p.wz; }
    } else {
      p.anim.pose(this.pose); S.solve(this.pose, p.anim.look);
      S.write(D, at, p.wx, p.wy, p.wz, p.wyaw, p.s * p.w, p.s, p.G);
      p.cx = p.wx; p.cy = p.wy; p.cz = p.wz; p.cacheOk = every > 1;
    }
    for (let i = 0; i < 24; i++) D[at + ROW * 4 + i] = p.look[i];
    D[at + ROW * 4 + 19] = p.body.layer; D[at + ROW * 4 + 30] = p.hd.layer; D[at + ROW * 4 + 31] = Math.max(0, p.hd.card);
    for (let i = 32; i < LOOK; i++) D[at + ROW * 4 + i] = p.look[i];
    if (level < 2 && p.mood) {
      const t = p.anim.clock, dt = p.moodT === undefined || t < p.moodT || t - p.moodT > 1 ? -1 : t - p.moodT; p.moodT = t;
      express(D, at + ROW * 4 + 44, p.mood, t, p.anim.clip, p.anim.talks && p.anim.chat > 0.5 ? 'talk' : p.anim.ocur, p.anim.look, dt);
    }
  }
  // Someone coming into view close by with a face already worn there takes another.
  untwin(list, cut) {
    const taken = this.taken ||= new Set(); taken.clear();
    const n = Math.min(list.length, TUNE.twinsN), fresh = p => cut || p.lod < 0 || p.snapLod;
    for (let i = 0; i < n; i++) { const p = list[i]; if (p.zd > TUNE.twinsM) break; if (!fresh(p)) taken.add(p.head); }
    for (let i = 0; i < n; i++) {
      const p = list[i]; if (p.zd > TUNE.twinsM) break;
      if (!fresh(p)) continue;
      if (taken.has(p.head)) p.crowd?.reface?.(p, taken);
      taken.add(p.head);
    }
  }

  clear() { for (const b of this.batches) { b.begin(); b.flush(); } for (const e of this.extras) e.clear?.(); this.frame++; this.release(); this.stats.drawn = this.stats.casters = 0; }
  reset() { this.clear(); this.geo.reset(); for (const e of this.extras) e.reset?.(); }
  dispose() {
    for (const b of this.batches) { b.mesh.material.dispose(); b.mesh.customDepthMaterial?.dispose(); b.dispose(); }
    for (const e of this.extras) e.dispose();
    this.geo.dispose(); this.tex.dispose(); this.prev?.dispose(); this.root.removeFromParent();
  }
}
