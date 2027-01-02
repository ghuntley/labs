// Skinning skeleton over the animator's bones, with helper bones that spread twist and hold volume at joints.
import * as THREE from '../gfx/three.js';
import { BONES, BONE, PARENTS } from './kit/core/rig.js';

const _t = new THREE.Quaternion(), _m = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1), _v = new THREE.Vector3();
const ID = new THREE.Quaternion();

function twist(q, axis, out) { // twist component of q about a principal axis (0 x, 1 y)
  const c = axis === 0 ? q.x : q.y, l = Math.hypot(c, q.w) || 1;
  return out.set(axis === 0 ? c / l : 0, axis === 1 ? c / l : 0, 0, q.w / l);
}

function drive(h, d) {
  switch (h.kind) {
    case 'untwist': twist(d, h.axis, _t); _t.invert(); return h.out.slerpQuaternions(ID, _t, h.f);
    case 'twist': twist(d, h.axis, _t); return h.out.slerpQuaternions(ID, _t, h.f);
    default: return h.out.slerpQuaternions(ID, d, h.f);
  }
}

/** Joint positions in the animator's order. */
export function kitJoints(K, jt, k) {
  const J = new Float32Array(BONES.length * 3), set = new Uint8Array(BONES.length);
  for (let i = 0; i < K.ncanon; i++) { const b = K.kit[i]; J[b * 3] = jt[i].x * k; J[b * 3 + 1] = jt[i].y * k; J[b * 3 + 2] = jt[i].z * k; set[b] = 1; }
  for (let b = 0; b < BONES.length; b++) if (!set[b]) J.copyWithin(b * 3, PARENTS[b] * 3, PARENTS[b] * 3 + 3);
  return J;
}

export function jointsOf(K, body, eyes, jaw) {
  const jt = body.jt.map(v => v.clone()), jb = body.jb.map(v => v.clone());
  for (const [i, s] of [[0, 'eyeL'], [1, 'eyeR']]) { jt[K.bi[s]].copy(eyes[i]); jb[K.bi[s]].copy(eyes[i]); }
  jt[K.bi.jaw].copy(jaw); jb[K.bi.jaw].copy(jaw);
  return { jt, jb };
}

/** fig: kit Figure. k scales the body. nExtra: free bones for cloth. */
export function buildSkeleton(K, body, fig, k, { jt, jb }, nExtra = 0) {
  const n = K.bones.length, list = [], bones = {}, inv = [];
  for (let i = 0; i < K.ncanon; i++) {
    const b = fig.bones[K.kit[i]];
    list.push(b); bones[K.bones[i]] = b;
    inv.push(_m.compose(_v.copy(jb[i]).multiplyScalar(k), body.qb[i], _one).clone().invert());
  }
  const local = i => { const p = K.parents[i]; return p < 0 ? body.qb[i].clone() : body.qb[p].clone().invert().multiply(body.qb[i]); };
  const helpers = K.helpers.map(([i, p, kind, d, f]) => {
    const name = K.bones[i], b = new THREE.Bone(); b.name = name; list[p].add(b); list[i] = b;
    const h = { i, p, kind, driver: d, f, bone: b, axis: /^(th|sh|knee|hip)/.test(name) ? 1 : 0, out: new THREE.Quaternion() };
    const wq = body.qb[p].clone().multiply(drive(h, local(d))), wp = jb[p].clone();
    if (kind === 'half') { b.position.copy(list[d].position); wp.copy(jb[d]); }
    inv[i] = _m.compose(wp.multiplyScalar(k), wq, _one).clone().invert();
    return h;
  });
  const extra = [];
  for (let i = 0; i < nExtra; i++) { const b = new THREE.Bone(); b.name = 'dyn' + i; list.push(b); inv.push(new THREE.Matrix4()); extra.push(b); }
  return { list, bones, helpers, skel: new THREE.Skeleton(list, inv), extra, jt, jb, n };
}

export function updateHelpers(S) {
  for (const h of S.helpers) h.bone.quaternion.copy(drive(h, S.list[h.driver].quaternion));
}
export { BONE };
