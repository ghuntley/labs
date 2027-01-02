// Hand-posed moments for two bodies, driven by `actor.data.pair` on the leading actor:
// { kind: 'hang' | 'hold' | 'grip', with: actor id, t, open }. Layout in ../pairs.js.
import * as THREE from '../../../vendor/three.module.min.js';
import { Poser, rot } from './pose.js';
import { fingerPose, FINGER_BONES } from '../../../anim/hands.js';
import { HANG, GRIP, OVER, INJECT } from '../pairs.js';

const L = p => new THREE.Vector3(-p[0], p[1], p[2]);   // [right, up, forward] -> figure frame
const arr = v => [v.x, v.y, v.z];
const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

// A leg hanging loose: thigh along `thigh`, shin along `shin`.
function dangle(P, s, thigh, shin) {
  const a = P.b['shin' + s].position.length(), b = P.b['foot' + s].position.length();
  const t = new THREE.Vector3(...thigh).normalize(), u = new THREE.Vector3(...shin).normalize();
  const knee = P.at('thigh' + s).addScaledVector(t, a), foot = knee.clone().addScaledVector(u, b);
  const pole = t.clone().sub(u); if (pole.lengthSq() < 1e-4) pole.set(0, 0, 1);
  P.reach('leg' + s, foot, arr(pole));
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(P.q('shin' + s));
  P.foot(s, arr(fwd.addScaledVector(u, 0.7)), arr(u));
  P.b['toe' + s].quaternion.identity();
}

function hang(N, M, st) {
  const t = st.t || 0, sw = Math.sin(t * 1.7), sw2 = Math.sin(t * 1.3 + 1);
  const rope = L(HANG.rope), clasp = L(HANG.clasp);
  // Neo: right shoulder hauled up to the rope, left side dragged down by the weight.
  N.hips([0, 1, 0], rot(2, 8, -8));
  N.own({ spine: [4, 4, -3], chest: [5, 5, -3], upperChest: [5, 5, -2], neck: [10, 10, 0], head: [10, 10, 0], shoulderR: [0, 0, -22], shoulderL: [0, -12, -8] });
  N.anchor('upperArmR', rope.clone().add(new THREE.Vector3(0.04, -0.6, 0)));
  // Wrist to wrist along one line, palms together.
  const axis = new THREE.Vector3(0.3, -1, 0.15).normalize(), side = new THREE.Vector3(0.2, 0, -1).normalize();
  N.anchor('upperArmL', clasp.clone().addScaledVector(axis, -(N.span('armL') - 0.04)));
  N.grasp('R', rope, [0, 1, 0.05], [1, 0, 0.2], [-1, 0, 0.3]);
  N.grasp('L', clasp.clone().addScaledVector(axis, 0.05).addScaledVector(side, -0.02), arr(axis), arr(side), [0.6, 0, -1]);
  dangle(N, 'L', [-0.12 + sw * 0.04, -1, 0.3 + sw * 0.06], [-0.1, -1, -0.3]);
  dangle(N, 'R', [-0.2, -1, 0.02 + sw2 * 0.06], [-0.12, -1, -0.35]);
  N.gaze(L(HANG.morpheus).add(new THREE.Vector3(0, 0.25, 0.7)), 0.65);

  // Morpheus: hung from his right wrist, the rest of him trailing clear of Neo's legs.
  const c = M.toLocal(N.toWorld(clasp));
  M.hips([0, 1, 0], rot(-4, 0, -10 + sw * 2));
  M.own({ spine: [-2, 0, -4], chest: [-3, -4, -4], upperChest: [-2, -4, -3], neck: [0, 0, 8], head: [0, 0, 8], shoulderR: [0, 0, -24], shoulderL: [0, 0, -4] });
  const dir = v => arr(M.toLocal(N.toWorld(clasp.clone().add(v))).sub(c));
  const up = new THREE.Vector3(...dir(axis)).negate(), back = new THREE.Vector3(...dir(side)).negate();
  M.anchor('upperArmR', c.clone().addScaledVector(up, -(M.span('armR') + 0.02)));
  M.grasp('R', c.clone().addScaledVector(up, 0.05).addScaledVector(back, -0.02), arr(up), arr(back), [-1, 0, 0.3]);
  M.reach('armL', M.off('upperArmL', [0.4, -1, 0.2 + sw * 0.08], M.span('armL') * 0.92), [0.3, 0, -1]);
  M.b.handL.quaternion.copy(rot(0, 0, -10));
  dangle(M, 'L', [0.1, -1, 0.12 + sw2 * 0.08], [0.05, -1, -0.2]);
  dangle(M, 'R', [-0.04, -1, 0.4 + sw * 0.08], [-0.05, -1, -0.35]);
  M.gaze(M.of(N, 'head').add(new THREE.Vector3(0.2, -0.35, 0.8)), 0.6);
}

// Torso of one partner in the hold. `o` runs from 0 (embracing) to 1 (a step apart).
function torso(P, lead, o, t) {
  const br = Math.sin(t * 2.4), k = P.k, h = P.fig.rest.hips.y;
  const mix = (a, b) => a.map((v, i) => v + (b[i] - v) * o);
  // Each shifts to their right so the heads pass cheek to cheek.
  P.hips(mix([-0.08, h - 0.01, 0.0], [0, h - 0.005, 0]), rot(...mix([2, 0, 1], [0, 0, 0])));
  if (lead) P.own({ spine: mix([3, -3, 2], [1, 0, 0]), chest: mix([4 + br * 0.6, -3, 2], [2 + br * 0.6, 0, 0]), upperChest: mix([4, -3, 2], [2, 0, 0]),
    neck: mix([10, 4, -4], [6, 0, 0]), head: mix([10, 10, -8], [6, 0, 0]), shoulderL: mix([0, -10, 0], [0, 0, br]), shoulderR: mix([0, 10, 0], [0, 0, -br]) });
  else P.own({ spine: mix([2, -3, 2], [0, 0, 0]), chest: mix([1 + br * 0.6, -3, 2], [-1 + br * 0.6, 0, 0]), upperChest: mix([0, -3, 2], [-1, 0, 0]),
    neck: mix([2, 4, -5], [-4, 0, 0]), head: mix([4, 12, -10], [-6, 0, 0]), shoulderL: mix([0, -14, 8], [0, 0, br]), shoulderR: mix([0, 14, -8], [0, 0, -br]) });
  const y = h * 0.09;
  P.reach('legL', [0.11 * k, y, 0.05], [0.2, 0, 1]); P.foot('L', [0.2, 0, 1]);
  P.reach('legR', [-0.12 * k, y, -0.07], [-0.2, 0, 1]); P.foot('R', [-0.2, 0, 1]);
  P.b.toeL.quaternion.identity(); P.b.toeR.quaternion.identity();
}

function hold(N, T, st) {
  const o = smooth(st.open || 0), t = st.t || 0;
  torso(N, true, o, t); torso(T, false, o, t + 1);
  const mixv = (a, b) => a.clone().lerp(b, o), mixa = (a, b) => a.map((v, i) => v + (b[i] - v) * o);
  const rest = (P, s, g) => P.off('upperArm' + s, [g * 0.12, -1, 0.12], P.span('arm' + s) + 0.04);
  for (const [s, g] of [['L', 1], ['R', -1]]) {
    // Neo's arms around her back.
    const back = N.of(T, 'upperChest', [-g * 0.03, s === 'L' ? -0.2 : -0.1, -0.14]);
    N.grasp(s, mixv(back, rest(N, s, g)), mixa([-g, 0.15, 0], [0, -1, 0.15]), mixa([0, 0, -1], [-g, 0, 0]), mixa([g, -0.8, -0.2], [g * 0.3, 0, -1]));
    // Hers around his neck and over his shoulders.
    const over = T.of(N, 'upperChest', [-g * 0.06, s === 'L' ? 0.13 : 0.07, -0.14]);
    T.grasp(s, mixv(over, rest(T, s, g)), mixa([-g, -0.2, 0], [0, -1, 0.15]), mixa([0, -0.2, -1], [-g, 0, 0]), mixa([g, -0.5, 0.3], [g * 0.3, 0, -1]));
  }
  if (o > 0) { N.gaze(N.of(T, 'head', [0, 0.07, 0.08]), o * 0.8); T.gaze(T.of(N, 'head', [0, 0.07, 0.08]), o * 0.8); }
}

// Fingers fanned and curled around a skull.
const CLUTCH = [0.3, 0.36, 0.38, 0.4, 0.44, 1, 0.4], _f = new Float64Array(60);
function clutch(P) {
  for (const i of [0, 1]) { fingerPose(_f, CLUTCH, 0, i); FINGER_BONES[i].forEach((n, j) => P.b[n]?.quaternion.fromArray(_f, j * 4)); }
}
const EYES = [0, 0.08, 0.09];

// Smith bent low over the seated prisoner, clutching his head. The prisoner keeps his own animation.
function grip(S, M, st) {
  const br = Math.sin((st.t || 0) * 3.1), y = S.fig.rest.hips.y * 0.09;
  S.hips([0, S.fig.rest.hips.y, 0], rot(18, 0, 0));
  S.own({ spine: [8, 0, 0], chest: [6 + br * 0.8, 0, 0], upperChest: [2, 0, 0], neck: [-12, 0, 0], head: [-8, 0, 0], shoulderL: [0, -16, 0], shoulderR: [0, 16, 0] });
  S.anchor('head', S.at('head').add(S.toLocal(M.toWorld(L(GRIP.smith))).sub(S.at('head', EYES))));
  const hp = S.at('hips');
  S.reach('legL', [hp.x + 0.18, y, hp.z + 0.08], [0.5, 0, 1]); S.foot('L', [0.4, 0, 1]);
  S.reach('legR', [hp.x - 0.18, y, hp.z - 0.12], [-0.5, 0, 1]); S.foot('R', [-0.4, 0, 1]);
  S.b.toeL.quaternion.identity(); S.b.toeR.quaternion.identity();
  S.gaze(S.of(M, 'head', EYES), 0.8);
  // Held fast: whatever the struggle underneath, his head stays where the hands are.
  const want = L(GRIP.morpheus);
  for (const n of ['spine', 'chest', 'upperChest']) {
    const o = M.at(n), have = M.at('head', EYES).sub(o).normalize(), to = want.clone().sub(o).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(have, to);
    M.set(n, M.q(n).premultiply(new THREE.Quaternion().slerp(q, n === 'upperChest' ? 0.8 : 0.5)));
  }
  // Morpheus's face is pulled up toward his.
  M.gaze(M.of(S, 'head', EYES), 0.45);
  for (const [s, g] of [['L', 1], ['R', -1]]) {
    const o = -g;   // Smith's left hand takes Morpheus's right side
    const at = S.of(M, 'head', [o * 0.096, 0.05, 0]);
    const dir = S.of(M, 'head', [o * (0.096 - 0.25), 0.95, -0.4]).sub(at).normalize();
    const palm = S.of(M, 'head', [0, 0.04, 0]).sub(at).normalize();
    S.grasp(s, at, arr(dir), arr(palm), [g * 0.35, -1, 0.3]);
  }
  clutch(S);
}

const fingers = (P, i, pose) => { fingerPose(_f, pose, 0, i); FINGER_BONES[i].forEach((n, j) => P.b[n]?.quaternion.fromArray(_f, j * 4)); };
const REST = [0.3, 0.3, 0.36, 0.42, 0.48, 0.3, 0.3];

// Smith stoops behind the chair, one hand on its back, his face beside the prisoner's.
function over(S, M, st) {
  const br = Math.sin((st.t || 0) * 1.6), y = S.fig.rest.hips.y * 0.09;
  S.hips([0, S.fig.rest.hips.y, 0], rot(22, 0, 0));
  S.own({ spine: [10, 0, 0], chest: [8 + br * 0.6, 0, 0], upperChest: [4, 0, 0], neck: [-14, 0, 0], head: [-10, 0, 0], shoulderL: [0, -6, 0], shoulderR: [0, 6, 0] });
  S.anchor('head', S.at('head').add(S.toLocal(M.toWorld(L(OVER.smith))).sub(S.at('head', EYES))));
  const hp = S.at('hips');
  S.reach('legL', [hp.x + 0.16, y, hp.z + 0.12], [0.4, 0, 1]); S.foot('L', [0.3, 0, 1]);
  S.reach('legR', [hp.x - 0.16, y, hp.z - 0.1], [-0.4, 0, 1]); S.foot('R', [-0.3, 0, 1]);
  S.b.toeL.quaternion.identity(); S.b.toeR.quaternion.identity();
  S.gaze(S.toLocal(M.toWorld(L(OVER.look))), 0.85);
  // Right hand on the top rail of the chair, left resting on his own thigh.
  const rail = S.toLocal(M.toWorld(new THREE.Vector3(0.1, 0.995, -0.3)));
  const fwd = S.toLocal(M.toWorld(new THREE.Vector3(0, 0, 1))).sub(S.toLocal(M.toWorld(new THREE.Vector3()))).normalize();
  S.grasp('R', rail, [fwd.x, -0.3, fwd.z], [0, -1, 0], [-0.6, -0.5, -0.5]);
  const knee = S.at('shinL').lerp(S.at('thighL'), 0.45).add(new THREE.Vector3(0.03, 0.02, 0.1));
  S.grasp('L', knee, [0, -1, 0.3], [0, 0, -1], [0.8, 0, -0.5]);
  fingers(S, 0, REST); fingers(S, 1, [0.5, 0.55, 0.6, 0.62, 0.65, 0.1, 0.6]);
}

// Where the syringe sits: its tail and the direction of the needle, in world space.
export function needle(M, t = 0) {
  const dir = M.toWorld(L(INJECT.dir)).sub(M.toWorld(new THREE.Vector3())).normalize();
  const neck = M.toWorld(M.at('neck').lerp(M.at('head'), 0.6));
  const tip = neck.addScaledVector(dir, -0.07 * (M.k / 1.04) + 0.015 - 0.04 * (1 - smooth(t / 0.45)));
  return { dir, tail: tip.clone().addScaledVector(dir, -INJECT.length) };
}

// An Agent bends in and presses the plunger, the barrel held in front of his fingers.
function inject(A, M, st) {
  const y = A.fig.rest.hips.y * 0.09, { dir, tail } = needle(M, st.t || 0);
  A.hips([0, A.fig.rest.hips.y - 0.08, -0.1], rot(20, 0, 0));
  A.own({ spine: [10, 0, 0], chest: [8, 0, 0], upperChest: [4, 0, 0], neck: [-8, 0, 0], head: [0, 0, 0], shoulderL: [0, -10, 0], shoulderR: [0, 16, 0] });
  A.reach('legL', [0.17, y, 0.05], [0.4, 0, 1]); A.foot('L', [0.3, 0, 1]);
  A.reach('legR', [-0.17, y, -0.15], [-0.4, 0, 1]); A.foot('R', [-0.3, 0, 1]);
  A.b.toeL.quaternion.identity(); A.b.toeR.quaternion.identity();
  const T = A.toLocal(tail), D = A.toLocal(tail.clone().add(dir)).sub(T).normalize();
  A.gaze(T.clone().addScaledVector(D, 0.2), 0.9);
  const up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3().crossVectors(up, D).normalize();   // to the left of the needle
  const grip = T.clone().addScaledVector(D, 0.035).addScaledVector(side, -0.04).addScaledVector(up, -0.01);
  const fd = D.clone().addScaledVector(up, -0.2).normalize();
  A.grasp('R', grip, arr(fd), arr(side.clone().addScaledVector(up, 0.1)), [-0.6, -1, 0]);
  // The left hand braces on the back of the prisoner's shoulder, out of the way of the barrel.
  const sh = A.of(M, 'upperArmR', [-0.02, -0.12, 0.08]);
  A.grasp('L', sh, [0, 0.3, 1], [-0.3, 0, 1], [0.8, -1, 0]);
  fingers(A, 1, [0.45, 0.5, 0.55, 0.8, 0.85, 0.1, 0.9]); fingers(A, 0, REST);
  // The prisoner turns his head away.
  M.turn('head', [0, 1, 0], 20 * smooth((st.t || 0) / 0.4));
}

export const KINDS = { hang, hold, grip, over, inject };

// Call once a frame after the animators have run.
export function pairDriver(V) {
  const live = new Map();
  const poser = (a, f) => {
    let e = live.get(f);
    if (!e) {
      const P = new Poser(f.fig), up = f.an.update;
      f.an.update = function (dt, x, ctx) { P.restore(); return up.call(this, dt, x, ctx); };
      live.set(f, e = { a, P });
    }
    return e.P;
  };
  return (dt, rdt, g) => {
    if (!V.figs) return;
    V.rescueNeedle = null;
    for (const [f, e] of live) if (V.figs.get(e.a) !== f) live.delete(f);
    for (const [a, f] of V.figs) {
      const st = a.data?.pair; if (!st || !KINDS[st.kind]) continue;
      const b = g.actor(st.with), f2 = b && V.figs.get(b); if (!f2) continue;
      const A = poser(a, f), B = poser(b, f2); if (!A.ok || !B.ok) continue;
      A.begin(); B.begin();
      if (st.clock) st.t = (st.t || 0) + (dt || 0);
      KINDS[st.kind](A, B, st);
      if (st.kind === 'inject') V.rescueNeedle = needle(B, st.t || 0);
      // Let the helper joints follow.
      for (const x of [f, f2]) x.fig.update(0, { camera: V.camera, dist: 2, g });
    }
  };
}
