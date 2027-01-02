// Skeleton construction and helper-bone driving.
import * as THREE from '../vendor/three.module.min.js';

const _q = new THREE.Quaternion(), _t = new THREE.Quaternion(), _m = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1), _v = new THREE.Vector3();

function twist(q, axis, out) { // twist component of q about a principal axis (0 x, 1 y, 2 z)
  const c = axis === 0 ? q.x : axis === 1 ? q.y : q.z, l = Math.hypot(c, q.w) || 1;
  out.set(0, 0, 0, q.w / l); if (axis === 0) out.x = c / l; else if (axis === 1) out.y = c / l; else out.z = c / l;
  return out;
}
const ID = new THREE.Quaternion();

function drive(h, get) {
  const d = get(h.driver);
  switch (h.kind) {
    case 'untwist': twist(d, h.axis, _t); _t.invert(); return h.out.slerpQuaternions(ID, _t, h.f);
    case 'twist': twist(d, h.axis, _t); return h.out.slerpQuaternions(ID, _t, h.f);
    default: return h.out.slerpQuaternions(ID, d, h.f);
  }
}

/** k scales the body. extra: number of additional free bones (cloth). eyes: [L,R] positions override. */
export function buildSkeleton(K, body, k, eyes, jaw, nExtra = 0) {
  const n = K.bones.length, list = [], bones = {}, rest = {}, inv = [];
  const jt = body.jt.map(v => v.clone()), jb = body.jb.map(v => v.clone());
  if (eyes) for (const [i, s] of [[0, 'eyeL'], [1, 'eyeR']]) { jt[K.bi[s]].copy(eyes[i]); jb[K.bi[s]].copy(eyes[i]); }
  if (jaw) { jt[K.bi.jaw].copy(jaw); jb[K.bi.jaw].copy(jaw); }
  for (let i = 0; i < K.ncanon; i++) {
    const b = new THREE.Bone(), p = K.parents[i]; b.name = K.bones[i];
    b.position.copy(jt[i]); if (p >= 0) { b.position.sub(jt[p]); list[p].add(b); }
    b.position.multiplyScalar(k);
    list.push(b); bones[b.name] = b; rest[b.name] = b.position.clone();
    inv.push(_m.compose(_v.copy(jb[i]).multiplyScalar(k), body.qb[i], _one).clone().invert());
  }
  const local = i => { const p = K.parents[i]; return p < 0 ? body.qb[i].clone() : body.qb[p].clone().invert().multiply(body.qb[i]); };
  const helpers = K.helpers.map(([i, p, kind, d, f]) => {
    const name = K.bones[i], b = new THREE.Bone(); b.name = name; list[p].add(b); list[i] = b;
    const h = { i, p, kind, driver: d, f, bone: b, axis: /^(th|sh|knee|hip)/.test(name) ? 1 : 0, out: new THREE.Quaternion() };
    const wq = body.qb[p].clone().multiply(drive(h, local)), wp = jb[p].clone();
    if (kind === 'half') { b.position.copy(list[d].position); wp.copy(jb[d]); }
    inv[i] = _m.compose(wp.multiplyScalar(k), wq, _one).clone().invert();
    return h;
  });
  const extra = [];
  for (let i = 0; i < nExtra; i++) { const b = new THREE.Bone(); b.name = 'dyn' + i; b.matrixAutoUpdate = true; list.push(b); inv.push(new THREE.Matrix4()); extra.push(b); }
  const skel = new THREE.Skeleton(list, inv);
  return { list, bones, rest, helpers, skel, extra, jt, jb, n };
}

export function updateHelpers(S) {
  const get = i => S.list[i].quaternion;
  for (const h of S.helpers) h.bone.quaternion.copy(drive(h, get));
}
