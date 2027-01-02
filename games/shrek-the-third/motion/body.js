// Body shape for contact solving. Uses the proxy the cast runtime publishes as `fig.body` when there is one,
// and otherwise measures the same shape from the generated mesh.
import * as THREE from '../vendor/three.module.min.js';
import { KIND } from '../beasts/build/geo.js';

// part -> bone it ends at (null: measured extent)
const BIPED = { hips: 'spine', spine: 'chest', chest: 'neck', neck: 'head', head: null };
const QUAD = { hips: 'spine', spine: 'chest', chest: 'neck', neck: 'neck2', neck2: 'head', head: null, tail1: 'tail2', tail2: 'tail3' };
for (const s of ['L', 'R']) {
  Object.assign(BIPED, { ['upperArm' + s]: 'foreArm' + s, ['foreArm' + s]: 'hand' + s, ['hand' + s]: null, ['thigh' + s]: 'shin' + s, ['shin' + s]: 'foot' + s, ['foot' + s]: null });
  for (const f of ['front', 'back']) Object.assign(QUAD, { [f + 'Upper' + s]: f + 'Lower' + s, [f + 'Lower' + s]: f + 'Foot' + s, [f + 'Foot' + s]: null });
}
// Loose or protruding things stay out of the proxy.
const LOOSE = /^(ear|earx|hat|plume|wing|claw|skirt|sk\d|gw\d|cp|cape|cloak|hair|braid|tail|queue|slv|d\d|ch_|fc_|tas|mane|robe|veil|beard|sash|scarf|coat|flap|tassel|lock|strand|chain|tie|ribbon|bell|train|hem)/i;
const TORSO = /^(hips|spine|chest)$/;

// Which part each bone of a skeleton belongs to. bones: [[name, parentName]].
export function owners(bones, table, alias = n => n) {
  const par = Object.fromEntries(bones), out = {};
  for (const [n] of bones) {
    let k = n, o = null;
    while (k) {
      const a = alias(k);
      if (a in table) { o = a; break; }
      if (/^shoulder|^clavicle/.test(k)) { o = 'chest'; break; }
      if (LOOSE.test(k)) break;
      k = par[k];
    }
    out[n] = o;
  }
  return out;
}
export const tableFor = rig => (rig === 'quad' ? QUAD : BIPED);

const pct = (arr, p) => { arr.sort((x, y) => x - y); return arr[Math.min(arr.length - 1, Math.max(0, Math.round(p * (arr.length - 1))))]; };
const r3 = v => Math.round(v * 1000) / 1000;

// Measure parts. at: { bone: [x,y,z] }. each(fn) calls fn(x, y, z, partName) for every solid vertex.
// Returns [[part, a(3), b(3), rx, rz, u(3), d(3), cap], ...] in rest space.
export function measure(rig, at, each, H) {
  const table = tableFor(rig), pts = {};
  const lim = at.upperArmL ? Math.abs(at.upperArmL[0]) * 1.08 : Infinity;
  each((x, y, z, o) => { if (o && at[o] && !(o === 'chest' && Math.abs(x) > lim)) (pts[o] ||= []).push(x, y, z); });
  // torso slices are cut by position so that blended skinning does not blur them
  const quad = rig === 'quad', ax = quad ? 2 : 1;
  if (at.hips && at.spine && at.chest) {
    const all = [...(pts.hips || []), ...(pts.spine || []), ...(pts.chest || [])]; pts.hips = []; pts.spine = []; pts.chest = [];
    for (let i = 0; i < all.length; i += 3) { const v = all[i + ax]; (v < at.spine[ax] ? pts.hips : v < at.chest[ax] ? pts.spine : pts.chest).push(all[i], all[i + 1], all[i + 2]); }
  }
  const out = [];
  for (const [name, end] of Object.entries(table)) {
    const P = pts[name]; if (!P || P.length < 24) continue;
    const o = new THREE.Vector3(...at[name]); let e = end && at[end] ? new THREE.Vector3(...at[end]) : end === 'neck2' && at.head ? new THREE.Vector3(...at.head) : null;
    let d;
    if (TORSO.test(name)) d = quad ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    else if (e) d = e.clone().sub(o).normalize();
    else if (name === 'head' && !quad) d = new THREE.Vector3(0, 1, 0);
    else if (/oot/.test(name)) d = new THREE.Vector3(0, 0, 1);
    else { d = new THREE.Vector3(); for (let i = 0; i < P.length; i += 3) d.x += P[i] - o.x, d.y += P[i + 1] - o.y, d.z += P[i + 2] - o.z; d.normalize(); }
    if (d.lengthSq() < 0.5) continue;
    // u across (sideways where possible), w the remaining axis
    const u = Math.abs(d.x) > 0.8 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0); u.addScaledVector(d, -u.dot(d)).normalize();
    const w = new THREE.Vector3().crossVectors(u, d);
    const T = [], U = [], W = [], q = new THREE.Vector3(), L = e ? e.distanceTo(o) : 0;
    for (let i = 0; i < P.length; i += 3) {
      q.set(P[i] - o.x, P[i + 1] - o.y, P[i + 2] - o.z); const t = q.dot(d); T.push(t);
      if (e && !TORSO.test(name) && (t < L * 0.1 || t > L * 0.9)) continue;
      U.push(q.dot(u)); W.push(q.dot(w));
    }
    if (U.length < 6) continue;
    const q0 = name === 'head' ? 0.06 : 0.04, u0 = pct(U, q0), u1 = pct(U, 1 - q0), w0 = pct(W, q0), w1 = pct(W, 1 - q0);
    let t0 = pct(T, 0.02), t1 = pct(T, 0.98);
    const limb = e && !TORSO.test(name);
    if (limb) { t0 = 0; t1 = L; }
    const ru = Math.max(H * 0.004, (u1 - u0) / 2), rw = Math.max(H * 0.004, (w1 - w0) / 2);
    // neighbouring torso slices overlap so that the stack has no waists
    const inner = name === 'spine' || (name === 'hips') || name === 'chest';
    if (inner) { const o_ = (t1 - t0) * 0.35; if (name !== 'hips') t0 -= o_; if (name !== 'chest') t1 += o_; }
    const cap = limb ? Math.min(ru, rw) : Math.min(ru, rw, Math.max(H * 0.004, (t1 - t0) / 2));
    const mid = (t0 + t1) / 2, half = limb ? L / 2 : Math.max(0, (t1 - t0) / 2 - cap);
    const c = o.clone().addScaledVector(u, (u0 + u1) / 2).addScaledVector(w, (w0 + w1) / 2);
    const A = c.clone().addScaledVector(d, mid - half), B = c.clone().addScaledVector(d, mid + half);
    out.push([name, ...A.toArray().map(r3), ...B.toArray().map(r3), r3(ru), r3(rw), ...u.toArray().map(r3), ...d.toArray().map(r3), r3(cap)]);
  }
  return out;
}

function measureGenerated(model) {
  const at = {}, list = model.bones.map(b => { at[b.name] = b.p; return [b.name, b.parent >= 0 ? model.bones[b.parent].name : null]; });
  const own = owners(list, tableFor(model.info.rig)), by = model.bones.map(b => own[b.name]);
  const skip = model.mats.map(m => m?.k === KIND.card || m?.k === KIND.feather);
  const { pos, si, surf } = model, n = pos.length / 3, step = Math.max(1, Math.floor(n / 12000));
  return measure(model.info.rig, at, fn => { for (let i = 0; i < n; i += step) if (!skip[surf[i * 4]]) fn(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], by[si[i * 4]]); }, model.info.height);
}

const _v = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Matrix4();

export class BodyProxy {
  constructor(fig) {
    this.fig = fig; const model = fig.model, S = fig.S;
    const rows = model._mproxy ||= (model.proxy || (model.pos ? measureGenerated(model) : []));
    this.parts = []; this.byName = {}; this.radius = {};
    for (const r of rows) {
      const i = S.i(r[0]); if (i < 0) continue;
      const V = k => new THREE.Vector3(r[k], r[k + 1], r[k + 2]);
      const d = V(12), u = V(9), w = new THREE.Vector3().crossVectors(u, d);
      const p = { name: r[0], bone: r[0], i, rx: r[7], rz: r[8], cap: r[15], r: (r[7] + r[8]) / 2, rest: { a: V(1), b: V(4), u, w, d },
        a: new THREE.Vector3(), b: new THREE.Vector3(), u: new THREE.Vector3(), w: new THREE.Vector3() };
      p.len = p.rest.a.distanceTo(p.rest.b);
      this.parts.push(p); this.byName[p.name] = p; this.radius[p.name] = p.r;
    }
    this.update();
  }
  // Refresh posed endpoints (model space, the space of fig.S.wp) from the solved skeleton.
  update() {
    const S = this.fig.S;
    for (const p of this.parts) { S.point(p.i, p.rest.a, p.a); S.point(p.i, p.rest.b, p.b); p.u.copy(p.rest.u).applyQuaternion(S.wq[p.i]); p.w.copy(p.rest.w).applyQuaternion(S.wq[p.i]); }
    return this;
  }
  part(n) { return this.byName[n] || null; }
  // Signed distance from a model-space point to one part (negative inside). `normal` receives the outward direction.
  dist(p, pt, normal) {
    if (typeof p === 'string') p = this.byName[p]; if (!p) return Infinity;
    _d.subVectors(p.b, p.a); const L2 = _d.lengthSq(); let t = L2 > 1e-12 ? _v.subVectors(pt, p.a).dot(_d) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    _c.copy(p.a).addScaledVector(_d, t); _v.subVectors(pt, _c);
    const cap = p.cap, x = _v.dot(p.u), y = _v.dot(p.w); _d.copy(_v).addScaledVector(p.u, -x).addScaledVector(p.w, -y); const z = _d.length();
    const k = Math.hypot(x / p.rx, y / p.rz, z / cap), len = _v.length();
    if (normal) { if (len > 1e-9) normal.copy(_d).multiplyScalar(1 / (cap * cap)).addScaledVector(p.u, x / (p.rx * p.rx)).addScaledVector(p.w, y / (p.rz * p.rz)).normalize(); else normal.copy(p.w); }
    return len > 1e-9 ? len - len / k : -cap;
  }
  // Nearest part to a model-space point: { part, d, normal }. `skip(part)` may exclude parts.
  nearest(pt, skip, out = { part: null, d: Infinity, normal: new THREE.Vector3() }) {
    out.part = null; out.d = Infinity;
    for (const p of this.parts) { if (skip && skip(p)) continue; const d = this.dist(p, pt); if (d < out.d) { out.d = d; out.part = p; } }
    if (out.part) this.dist(out.part, pt, out.normal);
    return out;
  }
  // Push a model-space point out of the body, leaving `margin`. Returns true if it moved.
  push(pt, margin = 0, skip) {
    let moved = false; const n = _n;
    for (let it = 0; it < 3; it++) { let any = false; for (const p of this.parts) { if (skip && skip(p)) continue; const d = this.dist(p, pt, n); if (d < margin) { pt.addScaledVector(n, margin - d); any = moved = true; } } if (!any) break; }
    return moved;
  }
  // Conversions between model space and world space.
  toWorld(pt, out = new THREE.Vector3()) { this.fig.inner.updateWorldMatrix(true, false); return out.copy(pt).applyMatrix4(this.fig.inner.matrixWorld); }
  toLocal(pt, out = new THREE.Vector3()) { this.fig.inner.updateWorldMatrix(true, false); return out.copy(pt).applyMatrix4(_m.copy(this.fig.inner.matrixWorld).invert()); }
  get scale() { return this.fig.root.scale.x; }
}
const _n = new THREE.Vector3();

// The proxy of a figure, refreshed from its solved skeleton.
export function bodyOf(fig) {
  if (!fig?.model || !fig.S) return null;
  let b = fig.body;
  if (!b || !b.parts?.length) { if (!fig._mb || fig._mb.model !== fig.model) { b = fig._mb = new BodyProxy(fig); b.model = fig.model; } b = fig._mb; }
  return b.parts.length ? b : null;
}
