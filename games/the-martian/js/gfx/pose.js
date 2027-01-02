// Hand-built poses for moments motion capture does not cover, such as getting up off the ground.
// A pose is solved once from where the hips sit and where hands and feet should be, all in the
// character's own space, and stored as joint rotations that blend smoothly.
import * as THREE from './three.js';

const V = (a) => new THREE.Vector3(...a);
const UP = new THREE.Vector3(0, 1, 0);

export function capture(A) { return { q: A.bones.map((b) => b.quaternion.clone()), p: A.bones[0].position.clone() }; }
export function apply(A, P, Q = P, u = 0) {
  A.bones.forEach((b, i) => b.quaternion.slerpQuaternions(P.q[i], Q.q[i], u));
  A.bones[0].position.lerpVectors(P.p, Q.p, u);
}

// spec: hip [x,y,z]; pitch (forward lean, 1.57 lies face down), yaw, roll in radians; bend curls the spine forward
// and turn twists it; nod and look move the head. Lh, Rh, Lf, Rf: { at, pole, to } for hands and feet.
export function solve(A, s) {
  A.play('idle', 0, 0); A.cur.t = 0; A.update(0);
  const pos = (n) => { A.mesh.updateMatrixWorld(true); return A.inner.worldToLocal(A.bone(n).getWorldPosition(new THREE.Vector3())); };
  const body = new THREE.Quaternion().setFromEuler(new THREE.Euler(s.pitch || 0, s.yaw || 0, s.roll || 0, 'YXZ'));
  A.bones[0].position.set(...s.hip); A.bones[0].quaternion.premultiply(body);
  const side = new THREE.Vector3(1, 0, 0).applyQuaternion(body), up = UP.clone().applyQuaternion(body);
  for (const [n, k] of [['Spine', 0.3], ['Spine1', 0.35], ['Spine2', 0.35]]) { A.twist(n, side, (s.bend || 0) * k); A.twist(n, up, (s.turn || 0) * k); }
  const chest = new THREE.Quaternion().setFromAxisAngle(up, s.turn || 0).multiply(new THREE.Quaternion().setFromAxisAngle(side, s.bend || 0)).multiply(body);
  const cs = new THREE.Vector3(1, 0, 0).applyQuaternion(chest), cu = UP.clone().applyQuaternion(chest);
  for (const [n, k] of [['Neck', 0.4], ['Head', 0.6]]) { A.twist(n, cu, (s.look || 0) * k); A.twist(n, cs, (s.nod || 0) * k); }
  const limb = (a, b, c, tip, L) => {
    if (!L) return;
    const S = pos(a), l1 = S.distanceTo(pos(b)), l2 = pos(b).distanceTo(pos(c)), T = V(L.at), d = T.clone().sub(S);
    const len = THREE.MathUtils.clamp(d.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.995); d.normalize();
    const along = (l1 * l1 - l2 * l2 + len * len) / (2 * len), out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const pole = V(L.pole); pole.addScaledVector(d, -pole.dot(d)).normalize();
    const E = S.clone().addScaledVector(d, along).addScaledVector(pole, out), end = S.clone().addScaledVector(d, len);
    A.aim(a, b, E.clone().sub(S), 1); A.aim(b, c, end.clone().sub(E), 1);
    if (L.to) A.aim(c, tip, V(L.to), 1);
  };
  for (const k of ['L', 'R']) {
    limb(`${k} UpperArm`, `${k} Forearm`, `${k} Hand`, `${k} Finger2`, s[k + 'h']);
    limb(`${k} Thigh`, `${k} Calf`, `${k} Foot`, `${k} Toe0`, s[k + 'f']);
  }
  const P = capture(A); P.side = cs; P.up = cu;
  return P;
}

// Solves a run of poses and returns a function that sets the body anywhere along it (0..1).
export function sequence(A, specs) {
  const K = specs.map((s) => solve(A, s));
  return (u) => {
    const f = THREE.MathUtils.clamp(u, 0, 1) * (K.length - 1), i = Math.min(K.length - 2, Math.floor(f)), t = f - i;
    apply(A, K[i], K[i + 1], t * t * (3 - 2 * t));
    return t < 0.5 ? K[i] : K[i + 1];
  };
}

// Fixes an object to a bone, placed and aimed in character space while the body is in its current pose.
export function attach(A, bone, obj, at, dir) {
  A.root.updateMatrixWorld(true);
  obj.position.set(...at); obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), V(dir).normalize());
  A.inner.add(obj); obj.updateMatrixWorld(true); A.bone(bone).attach(obj);
  return obj;
}

const prone = { Lf: { at: [0.3, 0.12, -0.86], pole: [1, 0, 0.2], to: [0.6, -0.3, -0.7] }, Rf: { at: [-0.16, 0.13, -0.97], pole: [-0.3, -1, 0], to: [-0.5, -0.3, -0.8] } };
const hand = (x, z) => ({ at: [x, 0.08, z], pole: [Math.sign(x) * 0.6, 0.4, -1], to: [0, -0.3, 1] });
const kneel = {
  hip: [0, 0.52, -0.1], pitch: 0.3, roll: -0.06, bend: 0.3, turn: 0.1, look: 0.25, nod: -0.35,
  Lh: { at: [0.17, 0.6, 0.3], pole: [1, 0.2, -0.3], to: [0, -0.6, 1] },
  Rh: { at: [-0.14, 0.66, 0.12], pole: [-1, 0, -0.5], to: [1, 0, 0.4] },
  Lf: { at: [0.16, 0.11, 0.3], pole: [0.1, 0.5, 1], to: [0.1, -0.6, 1] },
  Rf: { at: [-0.14, 0.14, -0.5], pole: [0, -1, 0.3], to: [0, -0.8, 0.4] },
};
// From lying face down to kneeling, a hand pressed to the right side.
export const RISE = [
  { hip: [0, 0.2, -0.2], pitch: 1.52, roll: 0.12, bend: -0.05, look: -0.9, nod: -0.25, ...prone,
    Lh: { at: [0.42, 0.08, 0.72], pole: [1, 0.3, -0.3], to: [-0.3, 0, 1] }, Rh: { at: [-0.4, 0.08, -0.05], pole: [-1, 0.6, 0], to: [0, -0.1, -1] } },
  { hip: [0, 0.2, -0.2], pitch: 1.48, roll: 0.05, bend: -0.2, look: -0.3, nod: -0.6, ...prone, Lh: hand(0.3, 0.42), Rh: hand(-0.3, 0.32) },
  { hip: [0, 0.24, -0.22], pitch: 1.3, bend: -0.45, look: 0.1, nod: -0.5, ...prone, Lf: { at: [0.3, 0.12, -0.7], pole: [1, -0.2, 0.5], to: [0.3, -0.3, -1] }, Lh: hand(0.28, 0.36), Rh: hand(-0.28, 0.32) },
  { hip: [0, 0.48, -0.3], pitch: 1.42, bend: -0.1, look: 0.2, nod: -0.7, Lh: hand(0.25, 0.3), Rh: hand(-0.25, 0.28),
    Lf: { at: [0.16, 0.1, -0.68], pole: [0.1, -1, 0.5], to: [0, -0.2, -1] }, Rf: { at: [-0.16, 0.1, -0.7], pole: [-0.1, -1, 0.5], to: [0, -0.2, -1] } },
  kneel,
];
// Kneeling at the same spot: reaching beside the helmet, then working at the side.
export const MEND = [
  { ...kneel, look: -0.2, nod: -0.1, Rh: { at: [-0.2, 1.08, 0.2], pole: [-1, -0.3, 0.2], to: [0.5, 0.6, -0.3] } },
  { ...kneel, bend: 0.4, look: -0.35, nod: 0.25, Lh: { at: [-0.02, 0.68, 0.2], pole: [1, -0.3, 0], to: [-0.8, -0.2, 0.2] }, Rh: { at: [-0.2, 0.66, 0.14], pole: [-1, 0, -0.5], to: [0.6, 0, 0.6] } },
];
