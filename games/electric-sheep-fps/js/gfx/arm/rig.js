// Adapted from games/hands-on. The arm mesh is derived from MakeHuman (CC0).
import * as THREE from '../three.js';

// Hand space (right hand): origin at the wrist, fingers toward -Z, back of the
// hand toward +Y, thumb toward -X. The left hand reuses this rig mirrored in X.

export const DIGITS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
export const CH = 5; // spread, twist, curl0, curl1, curl2
export const POSE_N = 5 * CH + 1; // + palm cup
export const CUP = 5 * CH;

const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), ONE = new THREE.Vector3(1, 1, 1);

export const newPose = () => new Float32Array(POSE_N);

/** Build a pose from { thumb:[spread,twist,c0,c1,c2], index:[spread,c0,c1,c2], cup } in degrees. */
export function pose(spec = {}) {
  const p = newPose(), r = Math.PI / 180;
  DIGITS.forEach((d, i) => {
    let a = spec[d] ?? spec.all;
    if (!a) return;
    if (a.length === 4) a = [a[0], 0, a[1], a[2], a[3]];
    for (let k = 0; k < CH; k++) p[i * CH + k] = a[k] * r;
  });
  p[CUP] = (spec.cup ?? 0) * r;
  return p;
}
export function mixPose(out, a, b, t) {
  for (let i = 0; i < POSE_N; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}
export function mixDigit(out, a, b, d, t) {
  for (let i = d * CH; i < d * CH + CH; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}

function basisQuat(x, y) {
  const X_ = new THREE.Vector3(...x).normalize(), Y_ = new THREE.Vector3(...y).normalize();
  const Z_ = new THREE.Vector3().crossVectors(X_, Y_).normalize();
  Y_.crossVectors(Z_, X_);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X_, Y_, Z_));
}

/** Shared, immutable description of the arm skeleton. */
export class RigDef {
  constructor(meta) {
    this.bones = meta.bones.map((b, i) => {
      const head = new THREE.Vector3(...b.head), tail = new THREE.Vector3(...b.tail);
      const q = basisQuat(b.x, b.y);
      const rest = new THREE.Matrix4().compose(head, q, ONE);
      return { ...b, i, head, tail, q, len: head.distanceTo(tail), rest, inv: rest.clone().invert(),
        dir: tail.clone().sub(head).normalize() };
    });
    this.idx = Object.fromEntries(this.bones.map(b => [b.name, b.i]));
    const B = n => this.bones[this.idx[n]];
    // The source rig's upper arm starts below the true shoulder pivot; lengthen
    // both segments to adult proportions. Skinning stretches along the bone.
    this.upperScale = 1.22; this.foreScale = 1.06;
    this.upperLen = B('upper').len * this.upperScale;
    this.foreLen = B('fore0').head.length() * this.foreScale;
    this.foreDir = B('fore0').head.clone().negate().normalize(); // elbow -> wrist in hand space
    this.digits = DIGITS.map((d, di) => {
      const segs = [0, 1, 2].map(j => B(d + j));
      const parent = d === 'ring' ? B('metaR') : d === 'pinky' ? B('metaP') : B('hand');
      const out = { name: d, segs, parent, rest: [0, 0, 0], local: [], offset: [] };
      let pq = parent.q, ph = parent.head;
      segs.forEach((s, j) => {
        const inv = pq.clone().invert();
        out.local.push(inv.clone().multiply(s.q));
        out.offset.push(s.head.clone().sub(ph).applyQuaternion(inv));
        pq = s.q; ph = s.head;
      });
      if (di > 0) {
        // Rest curl so that authored curl 0 is a straight finger.
        const ax = X.clone().applyQuaternion(segs[0].q);
        const flat = segs[0].dir.clone(); flat.y = 0; flat.normalize();
        const ang = (a, b) => Math.atan2(_v.crossVectors(b, a).dot(ax), a.dot(b));
        out.rest = [ang(flat, segs[0].dir), ang(segs[0].dir, segs[1].dir), ang(segs[1].dir, segs[2].dir)];
        out.restSpread = Math.atan2(-flat.x, -flat.z); // + toward thumb
      } else out.restSpread = 0;
      return out;
    });
  }
  bone(n) { return this.bones[this.idx[n]]; }
}

const _rot = new THREE.Quaternion(), _t = new THREE.Quaternion();
/** Local rotation of one joint given the pose. */
export function jointRot(out, dig, di, j, p) {
  const o = di * CH;
  out.copy(dig.local[j]);
  if (j === 0) {
    if (p[o]) out.multiply(_t.setFromAxisAngle(Y, p[o]));
    if (p[o + 1]) out.multiply(_t.setFromAxisAngle(Z, p[o + 1]));
  }
  return out.multiply(_t.setFromAxisAngle(X, -(p[o + 2 + j] - dig.rest[j])));
}

export function cupRot(out, name, cup) {
  if (name === 'metaR') return out.setFromEuler(_e.set(-cup * 0.35, cup * 0.15, -cup * 0.5, 'YXZ'));
  if (name === 'metaP') return out.setFromEuler(_e.set(-cup * 0.7, cup * 0.35, -cup, 'YXZ'));
  return out.identity();
}
const _e = new THREE.Euler();

/** Forward kinematics of one digit in hand space. Fills pos[4] and quat[3]. */
export function digitFK(def, di, p, pos, quat) {
  const dig = def.digits[di];
  const par = dig.parent;
  const pq = cupRot(_q2, par.name, p[CUP]);
  _v3.copy(par.head);
  for (let j = 0; j < 3; j++) {
    pos[j].copy(dig.offset[j]).applyQuaternion(pq).add(_v3);
    jointRot(quat[j], dig, di, j, p).premultiply(pq);
    pq.copy(quat[j]); _v3.copy(pos[j]);
  }
  pos[3].set(0, 0, -dig.segs[2].len).applyQuaternion(quat[2]).add(pos[2]);
  return pos;
}
export const fkBuf = () => ({ pos: [0, 1, 2, 3].map(() => new THREE.Vector3()), quat: [0, 1, 2].map(() => new THREE.Quaternion()) });

/** Point on a segment given in segment-local coords. */
export function segPoint(out, fk, j, x, y, z) {
  return out.set(x, y, z).applyQuaternion(fk.quat[j]).add(fk.pos[j]);
}

/**
 * One posed arm. All transforms are in the rig's own (right-handed) space.
 * `group` carries the mirror for left arms.
 */
export class Arm {
  constructor(def, geometry, material, side = 1) {
    this.def = def; this.side = side;
    this.group = new THREE.Group();
    this.group.scale.x = side;
    this.bones = def.bones.map(b => { const o = new THREE.Bone(); o.matrixAutoUpdate = false; o.name = b.name; return o; });
    this.mesh = new THREE.SkinnedMesh(geometry, material);
    for (const b of this.bones) this.mesh.add(b);
    this.skeleton = new THREE.Skeleton(this.bones, def.bones.map(b => b.inv.clone()));
    this.mesh.bind(this.skeleton, new THREE.Matrix4());
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.group.add(this.mesh);
    this.pose = newPose();
    this.handPos = new THREE.Vector3(); this.handQuat = new THREE.Quaternion();
    this.shoulder = new THREE.Vector3(); this.elbow = new THREE.Vector3(); this.wrist = new THREE.Vector3();
    this.pole = new THREE.Vector3(0.5, -1, 0.3);
    this.fk = fkBuf();
    this.twist = 0;
    this.handM = new THREE.Matrix4();
  }
  addSkinned(geometry, material) {
    const m = new THREE.SkinnedMesh(geometry, material);
    m.bind(this.skeleton, new THREE.Matrix4());
    m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
    this.group.add(m);
    return m;
  }
  /** Set targets in body space (unmirrored). */
  setHand(pos, quat) {
    this.handPos.copy(pos); this.handQuat.copy(quat);
    if (this.side < 0) { this.handPos.x = -pos.x; this.handQuat.set(quat.x, -quat.y, -quat.z, quat.w); }
  }
  setShoulder(pos) { this.shoulder.set(pos.x * this.side, pos.y, pos.z); }

  solve() {
    const { upperLen: a, foreLen: b } = this.def;
    const S = this.shoulder, W = this.wrist.copy(this.handPos);
    const d = _v.subVectors(W, S); let L = d.length(); d.divideScalar(L || 1);
    const maxL = (a + b) * 0.985, minL = Math.abs(a - b) + 0.12;
    // Let the shoulder travel rather than detach the hand from its target.
    if (L > maxL) { S.addScaledVector(d, L - maxL); L = maxL; }
    if (L < minL) { S.addScaledVector(d, L - minL); L = minL; }
    const along = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - along * along));
    // Pole: blend the authored hint with the direction the hand's own axis implies.
    const back = _v2.copy(this.def.foreDir).negate().applyQuaternion(this.handQuat);
    const pole = _v3.copy(this.pole).normalize().addScaledVector(back, this.follow ?? 0.8);
    pole.addScaledVector(d, -pole.dot(d)).normalize();
    this.elbow.copy(S).addScaledVector(d, along).addScaledVector(pole, h);
    this.bend = (this.bend || new THREE.Vector3()).crossVectors(d, pole).normalize();
  }

  update() {
    this.solve();
    const def = this.def, bones = this.bones;
    const S = this.shoulder, E = this.elbow, W = this.wrist;
    const up = def.bone('upper'), f0 = def.bone('fore0');
    // Rest hinge axis of the elbow.
    if (!def.hinge) def.hinge = new THREE.Vector3().crossVectors(up.dir, f0.dir).normalize();
    const ud = _u.subVectors(E, S).normalize(), fd = _f.subVectors(W, E).normalize();
    const hinge = _h.crossVectors(ud, fd).normalize();
    frameDelta(_qu, up.dir, def.hinge, ud, hinge);
    frameDelta(_qf, f0.dir, def.hinge, fd, hinge);
    bones[up.i].matrix.compose(S, _q.copy(_qu).multiply(up.q), _sc.set(1.04, 1.04, def.upperScale));

    // Forearm twist: how far the hand is rolled about the forearm relative to the neutral elbow frame.
    const neutral = _qn.copy(_qf);
    const rel = _qr.copy(neutral).invert().multiply(this.handQuat);
    const ax = def.foreDir;
    let tw = 2 * Math.atan2(rel.x * ax.x + rel.y * ax.y + rel.z * ax.z, rel.w);
    tw = Math.atan2(Math.sin(tw), Math.cos(tw));
    this.twist = tw;
    const shares = [0.12, 0.5, 0.88];
    for (let k = 0; k < 3; k++) {
      const b = def.bone('fore' + k);
      _q.setFromAxisAngle(fd, tw * shares[k]).multiply(_qf).multiply(b.q);
      bones[b.i].matrix.compose(_p.lerpVectors(E, W, k / 3), _q, _sc.set(1, 1, def.foreScale));
    }
    this.handM.compose(W, this.handQuat, ONE);
    bones[def.idx.hand].matrix.copy(this.handM);
    for (const n of ['metaR', 'metaP']) {
      const b = def.bone(n);
      setBone(bones[b.i], b.head, cupRot(_q, n, this.pose[CUP]));
      bones[b.i].matrix.premultiply(this.handM);
    }
    for (let di = 0; di < 5; di++) {
      digitFK(def, di, this.pose, this.fk.pos, this.fk.quat);
      for (let j = 0; j < 3; j++) {
        const o = bones[def.digits[di].segs[j].i];
        o.matrix.compose(this.fk.pos[j], this.fk.quat[j], ONE).premultiply(this.handM);
      }
    }
    for (const b of bones) b.matrixWorldNeedsUpdate = true;
  }
}
const _sc = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3(), _h = new THREE.Vector3(), _p = new THREE.Vector3();
const _qu = new THREE.Quaternion(), _qf = new THREE.Quaternion(), _qn = new THREE.Quaternion(), _qr = new THREE.Quaternion();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
function frame(m, dir, hinge) {
  _a.copy(dir).normalize(); _b.crossVectors(hinge, _a).normalize(); _c.crossVectors(_a, _b);
  return m.makeBasis(_c, _b, _a);
}
function frameDelta(out, d0, h0, d1, h1) {
  frame(_m, d0, h0).transpose(); frame(_m2, d1, h1);
  return out.setFromRotationMatrix(_m2.multiply(_m));
}
function setBone(b, p, q) { b.matrix.compose(p, q, ONE); }
