// Loading, rigging and the shared life cycle of machine models.
import * as THREE from '../vendor/three.module.min.js';
import { budgetFor } from './tuning.js';

export const DIR = 'assets/machines/';
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ assets
const cache = new Map();
let epoch = 0;

function floats(a, n = a.itemSize) {
  if (!a.isInterleavedBufferAttribute && !a.normalized && a.array instanceof Float32Array && a.itemSize === n) return a.array;
  const o = new Float32Array(a.count * n);
  for (let i = 0; i < a.count; i++) { o[i * n] = a.getX(i); o[i * n + 1] = a.getY(i); if (n > 2) o[i * n + 2] = a.getZ(i); if (n > 3) o[i * n + 3] = a.getW(i); }
  return o;
}
function bytes(a) {
  if (!a) return null;
  if (!a.isInterleavedBufferAttribute) return a.array;
  const o = new Uint8Array(a.count * 4); for (let i = 0; i < a.count; i++) o.set([a.getX(i), a.getY(i), a.getZ(i), a.getW(i)], i * 4); return o;
}

function shrink(t, lim) {
  const img = t.image; if (!img?.width || Math.max(img.width, img.height) <= lim || typeof document === 'undefined') return t;
  const k = lim / Math.max(img.width, img.height), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
  t.dispose(); t.image = c; t.needsUpdate = true; return t;
}

function hold(key, make) {
  let e = cache.get(key);
  if (!e) { e = { p: make(), used: epoch }; e.p.catch(() => cache.delete(key)); cache.set(key, e); }
  e.used = epoch; return e.p;
}

/** {meta, parts: {name: {pos, nrm, uv, aux, idx, count, extras}}} */
export function loadModel(R, name) {
  return hold('m:' + name, async () => {
    const g = await R.assets.gltf(`${DIR}${name}.glb`), parts = {};
    g.scene.traverse(o => {
      if (!o.isMesh) return; const A = o.geometry.attributes;
      parts[o.name] = { pos: floats(A.position), nrm: floats(A.normal), uv: floats(A.uv), aux: bytes(A._aux), idx: o.geometry.index.array, count: A.position.count, extras: o.userData };
    });
    return { meta: g.scene.userData || {}, parts };
  });
}

/** Colour, occlusion/roughness/metal and normal maps. The lowest tier keeps colour only. */
export function loadMaps(R, name, o = {}) {
  const B = budgetFor(R.q), lim = Math.min(B.tex, o.max || 4096), lite = (R.q.detail ?? 2) === 0;
  return hold(`t:${name}:${lim}`, async () => {
    const get = (s, srgb, l) => R.assets.texture(`${DIR}${name}_${s}.webp`, { srgb, repeat: !!o.repeat, flipY: false, aniso: R.q.aniso || 4 }).then(t => shrink(t, l));
    const dl = R.q.handheld ? Math.min(lim, R.q.dataSize || lim) : lim;
    const [c, orm, n] = await Promise.all([get('c', true, lim), lite ? null : get('o', false, dl), lite && !o.needN ? null : get('n', false, dl)]);
    return { c, o: orm, n };
  });
}

/** Tiling close-up detail from scanned steel, for desktop tiers. */
export function loadDetail(R, name = 'detail') {
  if (!budgetFor(R.q).detail) return Promise.resolve(null);
  return hold(`t:${name}:1024`, async () => {
    const get = s => R.assets.texture(`${DIR}${name}_${s}.webp`, { srgb: false, repeat: true, flipY: false, aniso: R.q.aniso || 4 });
    const [c, o] = await Promise.all([get('c'), get('o')]); return { c, o, n: null };
  });
}

export function trim(keep = 1) {
  // Shared geometry holds on to the models and maps it was built from.
  let last = -1; for (const [k, e] of cache) if (k[0] === 's') last = Math.max(last, e.used);
  for (const e of cache.values()) e.used = Math.max(e.used, last);
  epoch++;
  for (const [k, e] of cache) {
    if (epoch - e.used <= keep) continue;
    cache.delete(k);
    e.p.then(v => { for (const t of [v.c, v.o, v.n]) t?.dispose?.(); v.dispose?.(); }, () => {});
    if (k[0] === 'm') assetsRef?.release?.(`${DIR}${k.slice(2)}.glb`);
    if (k[0] === 't') assetsRef?.release?.(`${DIR}${k.split(':')[1]}_`);
  }
}
let assetsRef = null;
export const shared = (key, make) => hold('s:' + key, () => Promise.resolve(make()));
export const useAssets = R => { assetsRef = R.assets; };

// ------------------------------------------------------------------ rigs
// A rig is one skinned mesh assembled from rigid parts and tubes. Bone matrices are written
// directly, in the mesh's own space.
export class RigBuilder {
  constructor() { this.items = []; this.bones = 0; this.nv = 0; this.ni = 0; }
  bone(n = 1) { const b = this.bones; this.bones += n; return b; }
  /** A rigid part on one bone, optionally pre-transformed. */
  part(p, bone, m = null, aux = null) { if (!p) return bone; this.items.push({ p, bone, m, aux }); this.nv += p.count; this.ni += p.idx.length; return bone; }
  raw(g) { this.items.push({ g }); this.nv += g.pos.length / 3; this.ni += g.idx.length; return this; }
  build() {
    const nv = this.nv, P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), X = new Uint8Array(nv * 4);
    const SI = new (this.bones > 255 ? Uint16Array : Uint8Array)(nv * 4), SW = new Uint8Array(nv * 4), I = new (nv > 65535 ? Uint32Array : Uint16Array)(this.ni);
    let v = 0, f = 0; const a = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const it of this.items) {
      if (it.g) {
        const g = it.g, c = g.pos.length / 3;
        P.set(g.pos, v * 3); N.set(g.nrm, v * 3); U.set(g.uv, v * 2); if (g.aux) X.set(g.aux, v * 4); SI.set(g.si, v * 4); SW.set(g.sw, v * 4);
        for (let i = 0; i < g.idx.length; i++) I[f + i] = g.idx[i] + v;
        v += c; f += g.idx.length; continue;
      }
      const { p, bone, m, aux } = it;
      if (m) {
        nm.getNormalMatrix(m);
        for (let i = 0; i < p.count; i++) { a.fromArray(p.pos, i * 3).applyMatrix4(m).toArray(P, (v + i) * 3); a.fromArray(p.nrm, i * 3).applyMatrix3(nm).normalize().toArray(N, (v + i) * 3); }
      } else { P.set(p.pos, v * 3); N.set(p.nrm, v * 3); }
      U.set(p.uv, v * 2); if (p.aux) X.set(p.aux, v * 4);
      for (let i = 0; i < p.count; i++) { SI[(v + i) * 4] = bone; SW[(v + i) * 4] = 255; if (aux) aux(X, (v + i) * 4); }
      const flip = m && m.determinant() < 0;
      for (let i = 0; i < p.idx.length; i += 3) { I[f + i] = p.idx[i] + v; I[f + i + 1] = p.idx[i + (flip ? 2 : 1)] + v; I[f + i + 2] = p.idx[i + (flip ? 1 : 2)] + v; }
      v += p.count; f += p.idx.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    g.setAttribute('aux', new THREE.BufferAttribute(X, 4)); g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4, true));
    g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

/** A tube along +Z from z=0 to z=len, bound to `nodes` bones starting at `bone`.
 * profile: [[t, r, slope?], ...] rings within one link. */
export function tube({ len, nodes, bone, sides = 8, radius = () => 0.2, links = 16, profile = [[0, 1]], tile = 4, aux = [0, 0, 0, 0], twist = 0, v0 = 0, cap = true }) {
  const rings = [];
  for (let i = 0; i < links; i++) for (const [t, r, sl] of profile) rings.push([(i + t) / links, r, sl]);
  rings.push([1, profile[0][1]]); if (cap) rings.push([1, 0]);
  const R = rings.length, C = sides + 1, nv = R * C;
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), ax = new Uint8Array(nv * 4), si = new Uint16Array(nv * 4), sw = new Uint8Array(nv * 4), idx = [];
  for (let i = 0; i < R; i++) {
    const [u, k] = rings[i], r = radius(u) * k, z = u * len;
    const a = rings[Math.max(0, i - 1)], b = rings[Math.min(R - 1, i + 1)];
    const slope = rings[i][2] ?? ((radius(b[0]) * b[1]) - (radius(a[0]) * a[1])) / Math.max(1e-4, (b[0] - a[0]) * len);
    const s = u * (nodes - 1), j = Math.min(nodes - 2, Math.floor(s)), w = Math.round((s - j) * 255);
    for (let c = 0; c < C; c++) {
      const q = i * C + c, an = c / sides * Math.PI * 2 + twist, cx = Math.cos(an), cy = Math.sin(an), l = Math.hypot(1, slope);
      pos.set([cx * r, cy * r, z], q * 3); nrm.set([cx / l, cy / l, -slope / l], q * 3); uv.set([c / sides, v0 + u * links / tile], q * 2);
      ax.set(aux, q * 4); if (aux[3] === 255) ax[q * 4 + 3] = Math.round(u * 255);
      si[q * 4] = bone + j; si[q * 4 + 1] = bone + j + 1; sw[q * 4] = 255 - w; sw[q * 4 + 1] = w;
      if (i < R - 1 && c < sides) idx.push(q, q + 1, q + C, q + 1, q + C + 1, q + C);
    }
  }
  return { pos, nrm, uv, aux: ax, si, sw, idx };
}

/** A part as plain geometry. */
export function plain(p) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
  g.setAttribute('aux', new THREE.BufferAttribute(p.aux || new Uint8Array(p.count * 4), 4)); g.setIndex(new THREE.BufferAttribute(p.idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}

let hidden = null;
/** Make a mesh that only casts shadows. */
export function asShadow(m) {
  if (!hidden) { hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }); hidden.userData.noMx = true; hidden.name = 'shade'; }
  m.material = hidden; m.castShadow = true; m.receiveShadow = false; m.name = 'shade';
  Object.assign(m.userData, { noGI: true, noAO: true, fxSurface: 'shade' });
  const g = m.geometry; g.setDrawRange(0, 0);
  m.onBeforeShadow = () => { g.drawRange.count = Infinity; }; m.onAfterShadow = () => { g.drawRange.count = 0; };
  return m;
}

const ID = new THREE.Matrix4();
export class Rig {
  constructor(n) {
    this.n = n; this.m = new Float32Array(n * 16);
    for (let i = 0; i < n; i++) ID.toArray(this.m, i * 16);
    const bones = Array.from({ length: n }, () => new THREE.Bone());
    this.skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()));
    this.skeleton.computeBoneTexture();
    this.dirty = true;
    this.skeleton.update = () => { if (!this.dirty) return; this.dirty = false; this.skeleton.boneMatrices.set(this.m); this.skeleton.boneTexture.needsUpdate = true; };
  }
  mesh(geo, mat, radius = 10, center = [0, 0, 0]) {
    const s = new THREE.SkinnedMesh(geo, mat); s.bindMode = THREE.DetachedBindMode; s.bind(this.skeleton, ID);
    s.boundingSphere = new THREE.Sphere(new THREE.Vector3(...center), radius); s.boundingBox = new THREE.Box3().setFromCenterAndSize(s.boundingSphere.center, new THREE.Vector3(radius, radius, radius));
    s.receiveShadow = true; s.userData.noGI = true; return s;
  }
  set(i, m) { m.toArray(this.m, i * 16); this.dirty = true; }
  /** Frames along a polyline (body space), +Z along the path, by parallel transport. */
  path(bone, P, n, up = [0, 1, 0], scale = 1) {
    const M = this.m; let ux = up[0], uy = up[1], uz = up[2];
    for (let k = 0; k < n; k++) {
      const i = k * 3, a = Math.max(0, k - 1) * 3, b = Math.min(n - 1, k + 1) * 3;
      let tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      let xx = uy * tz - uz * ty, xy = uz * tx - ux * tz, xz = ux * ty - uy * tx, xl = Math.hypot(xx, xy, xz);
      if (xl < 1e-4) { xx = tz; xy = 0; xz = -tx; xl = Math.hypot(xx, xz) || 1; if (Math.abs(xx) + Math.abs(xz) < 1e-4) { xx = 1; xl = 1; } }
      xx /= xl; xy /= xl; xz /= xl;
      ux = ty * xz - tz * xy; uy = tz * xx - tx * xz; uz = tx * xy - ty * xx;
      const o = (bone + k) * 16, s = scale;
      M[o] = xx * s; M[o + 1] = xy * s; M[o + 2] = xz * s; M[o + 3] = 0; M[o + 4] = ux * s; M[o + 5] = uy * s; M[o + 6] = uz * s; M[o + 7] = 0;
      M[o + 8] = tx * s; M[o + 9] = ty * s; M[o + 10] = tz * s; M[o + 11] = 0; M[o + 12] = P[i]; M[o + 13] = P[i + 1]; M[o + 14] = P[i + 2]; M[o + 15] = 1;
    }
    this.dirty = true;
  }
  dispose() { this.skeleton.dispose(); }
}

// ------------------------------------------------------------------ posing helpers
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _d = new THREE.Vector3();
/** Matrix at `o` with +Z toward `to` and +Y leaning to `up`. */
export function aim(out, o, to, up, s = 1) {
  _z.subVectors(to, o); if (_z.lengthSq() < 1e-12) _z.set(0, 0, 1); _z.normalize();
  _x.crossVectors(up, _z); if (_x.lengthSq() < 1e-8) _x.set(1, 0, 0).cross(_z); if (_x.lengthSq() < 1e-8) _x.set(0, 0, 1);
  _x.normalize(); _y.crossVectors(_z, _x);
  out.makeBasis(_x, _y, _z); if (s !== 1) out.scale(_d.set(s, s, s)); out.setPosition(o); return out;
}
/** Two-bone IK. Writes the elbow into `mid` and the reachable end into `end`. */
export function ik(root, target, l1, l2, pole, mid, end) {
  _d.subVectors(target, root); let d = _d.length(); if (d < 1e-6) { _d.set(0, 0, 1); d = 1e-6; } else _d.divideScalar(d);
  const dd = clamp(d, Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.999);
  const a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  _y.copy(pole).addScaledVector(_d, -pole.dot(_d)); if (_y.lengthSq() < 1e-8) _y.set(0, 1, 0); _y.normalize();
  mid.copy(root).addScaledVector(_d, a).addScaledVector(_y, h); end.copy(root).addScaledVector(_d, dd);
  return d;
}

/** Damped spring on a Vector3. */
export class Spring3 {
  constructor(hz = 2, zeta = 0.6) { this.x = new THREE.Vector3(); this.v = new THREE.Vector3(); this.w = hz * Math.PI * 2; this.z = zeta; }
  snap(t) { this.x.copy(t); this.v.set(0, 0, 0); return this.x; }
  step(t, dt) {
    const n = Math.max(1, Math.ceil(dt / (1 / 60))), h = dt / n, K = this.w * this.w, C = 2 * this.z * this.w, inv = 1 / (1 + C * h + K * h * h);
    for (let i = 0; i < n; i++) for (const c of 'xyz') { this.v[c] = (this.v[c] + K * (t[c] - this.x[c]) * h) * inv; this.x[c] += this.v[c] * h; }
    return this.x;
  }
}

// ------------------------------------------------------------------ life cycle
// V.model passes the Prop itself when a model backs a prop; accept options on either.
export const opts = p => ({ ...(p?.data || {}), ...(p || {}) });
export const isProp = o => !!(o.g && o.data);

/**
 * The view calls userData.set(prop.data) once and userData.update(dt, prop.data, prop) every frame.
 * Models created directly animate themselves until someone calls update.
 * tick(dt, snap, prop): snap is true on the first call and after a reset.
 */
export function wire(V, root, st, tick, o, dispose, alias = null) {
  const defaults = { ...st };
  let src = isProp(o) ? o.data : null, fresh = true, manual = false, last = -1, gone = false, prop = isProp(o) ? o : null;
  const read = s => { if (!s) return; if (alias) alias(s, st); for (const k in st) if (s[k] !== undefined) st[k] = s[k]; };
  const run = dt => { const f = fresh && !!root.parent; if (f) fresh = false; tick(dt, f, prop); };
  read(o);
  const u = root.userData;
  u.machine = true; u.state = st; u.dress = 'skip'; u.contact = false;
  u.dispose = () => { if (gone) return; gone = true; V.machines?.undrive?.(auto); dispose(); };
  V.R.onDispose?.(u.dispose);
  u.set = s => {
    // A cached set hands the same model a fresh prop: start again from the defaults.
    if (src && s && s !== src) { Object.assign(st, defaults); src = s; fresh = true; }
    read(s); if (!fresh) tick(0, false, prop);
    return root;
  };
  u.update = (dt, s, pr) => { manual = true; if (pr?.data) { src = pr.data; prop = pr; } read(s || src); run(dt || 0); };
  const auto = dt => { if (manual || gone || !root.parent) return; read(src); run(dt); };
  if (V.machines?.drive) { if (!isProp(o)) V.machines.drive(auto); }
  else {
    let mesh = null; root.traverse(n => { if (!mesh && n.isMesh) mesh = n; });
    if (mesh) {
      const prev = mesh.onBeforeRender;
      mesh.onBeforeRender = function (...a) {
        prev.apply(this, a);
        const g = V.g, now = g ? g.time : performance.now() / 1000;
        if (now === last && !fresh) return;
        const dt = last < 0 ? 0 : clamp(now - last, 0, 0.1); last = now; auto(dt);
      };
    }
  }
  tick(0, true, prop);
  return root;
}
