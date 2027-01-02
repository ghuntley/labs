// How a body moves: clips, authored poses, blending, gaze and posture.
// A Mover drives the bones of one Figure. The Figure owns the mesh, the shading and the face.
import * as THREE from './three.js';
import { pack } from './assets.js';
import { Pose, AnimLib, TRACKS, UPPER, makePose } from '../anim.js';
import { qaxis } from '../math.js';
import { clamp, lerp, damp, smooth } from '../util.js';

let lib = null, POSES = null;
const UPPER_ONLY = new Set(['open', 'cheer', 'pull', 'brace', 'tend', 'guard']);
const AIR = new Set(['float', 'aim', 'dive', 'shield', 'stiff', 'haul']);
export async function loadClips() {
  if (lib) return lib;
  const pk = await pack('anims.bin');
  if (lib) return lib;
  lib = new AnimLib(pk);
  const lie = makePose({ hips: [-90, 0, 0], root: [0, 0.13, 0], air: true, arms: [[0.3, -1, 0.05], [0.1, -1, 0.25]], legs: [[0.1, -1, 0.02], [0.08, -1, -0.02], 30] });
  const open = makePose({ spine: [-4, 0, 0], head: [-8, 0, 0], arms: [[0.8, -0.3, 0.5], [0.6, 0.1, 0.8], [0, 0.3, 1]], fist: 0.05 });
  const cheer = makePose({ spine: [-6, 0, 0], head: [-12, 0, 0], arms: [[0.6, 0.8, 0.1], [0.3, 1, 0.15]], fist: 0.5 });
  const float = makePose({ root: [0, 1, 0], air: true, spine: [6, 0, 0], head: [-5, 0, 0], armL: [[0.3, -0.9, 0.25], [0.05, -0.45, 0.9]], armR: [[0.28, -0.95, 0.1], [0.1, -0.7, 0.7]], legL: [[0.1, -0.9, 0.4], [0.04, -0.95, -0.3], 40], legR: [[0.1, -1, 0.15], [0.04, -0.9, -0.4], 40], fist: 0.35 });
  const haul = makePose({ root: [0, 1, 0], air: true, spine: [25, 0, 0], head: [-20, 0, 0], arms: [[0.45, -0.1, 0.9], [-0.2, -0.1, 1], [0, -1, 0]], legs: [[0.1, -1, 0], [0.05, -1, -0.2], 40], fist: 0.6 });
  const pull = makePose({ spine: [-8, 0, 0], head: [8, 0, 0], arms: [[0.15, -0.6, 0.8], [-0.1, 0.15, 1]], fist: 0.9 });
  const brace = makePose({ spine: [8, 0, 0], head: [10, 0, 0], arms: [[0.35, -0.5, 0.8], [-0.5, 0.8, 0.3]], fist: 0.8 });
  const tend = makePose({ spine: [4, 0, 0], head: [6, 0, 0], armR: [[0.2, -0.5, 0.85], [-0.1, 0.4, 0.9]], fist: 0.3 });
  const guard = makePose({ spine: [10, 15, 0], head: [8, -15, 0], armL: [[0.3, -0.6, 0.7], [-0.3, 0.8, 0.5]], armR: [[0.3, -0.7, 0.5], [-0.4, 0.8, 0.4]], fist: 1 });
  const lotus = makePose({ root: [0, 0.2, 0], air: true, spine: [4, 0, 0], head: [6, 0, 0], arms: [[0.3, -0.9, 0.3], [0.35, -0.35, 0.9], [0, 1, 0]],
    legL: [[0.75, -0.12, 0.65], [-0.95, -0.05, 0.3], 20, [0.8, 0.2, 0.5]], legR: [[0.75, -0.18, 0.65], [-0.95, 0.02, 0.15], 20, [0.8, 0.2, 0.5]], fist: 0.2 });
  // weightless: aiming, diving head first, feet first behind frozen legs, and frozen stiff
  const gun = [[0.1, -0.12, 1], [-0.12, 0.02, 1], [-1, 0, 0]];
  const aim = makePose({ root: [0, 0, 0], air: true, spine: [8, -10, 0], head: [-6, 10, 0], armR: gun, armL: [[0.3, -0.4, 0.85], [-0.75, 0.3, 0.6]],
    legL: [[0.12, -0.8, 0.55], [0.05, -0.9, -0.45], 40], legR: [[0.12, -1, 0.1], [0.05, -0.85, -0.5], 45], fist: 0.9 });
  const dive = makePose({ root: [0, 0, 0], air: true, hips: [70, 0, 0], armSpace: 'body', head: [-55, 0, 0], armR: gun, armL: [[0.25, -0.3, -0.9], [0.15, -0.3, -0.95]],
    legL: [[0.08, -1, 0.05], [0.05, -1, -0.1], 60], legR: [[0.08, -1, 0.15], [0.05, -0.95, -0.3], 60], fist: 0.8 });
  const shield = makePose({ root: [0, 0, 0], air: true, hips: [-62, 0, 0], spine: [40, 0, 0], armSpace: 'body', head: [10, 0, 0], armR: [[0.35, 0.05, 1], [-0.1, 0.05, 1], [-1, 0, 0]], armL: [[0.3, -0.2, 0.9], [-0.8, 0.2, 0.5]],
    legSpace: 'body', legs: [[0.18, 0.25, 1], [0.02, -0.45, 0.9], 10, [0, 1, 0]], fist: 0.9 });
  const stiff = makePose({ root: [0, 0, 0], air: true, spine: [-8, 0, 0], head: [-10, 0, 0], arms: [[0.55, -0.8, 0.2], [0.5, -0.8, 0.3]], legs: [[0.2, -1, 0.05], [0.2, -1, 0], 40], fist: 0.1 });
  POSES = { lie, open, cheer, float, haul, pull, brace, tend, guard, lotus, aim, dive, shield, stiff };
  return lib;
}
export const clipLength = n => lib?.clips[n]?.dur ?? 1;
export const clips = () => lib;

const TMP = new Pose(), TMP2 = new Pose(), Q = [0, 0, 0, 1];
const rot = (P, b, x, y, z, a) => { if (a) P.post(b, qaxis(x, y, z, a, Q)); };
const GAIT = { walk: 1.45, march: 1.4, jog: 3.6, run: 6.2 }; // hip heights per second
const TMP3 = new Pose(), Z = new THREE.Vector3(0, 0, 1);

export class Mover {
  // f: the Figure, with def, o, bones, root, scale, height, eyeH, hip and bone(name).
  constructor(f) {
    this.f = f; this.def = f.def; this.o = f.o; this.bones = f.bones; this.scale = f.scale; this.hip = f.hip;
    const def = f.def, o = f.o;
    this.t = o.seed ?? Math.random() * 10; this.phase = this.t % 1; this.sp = 0; this.move = 0; this.talkW = 0; this.lookA = 0; this.lookP = 0;
    this.state = ''; this.stateT = 0; this.fade = 1; this.fadeT = 0.3; this.init = false; this.oneShot = null;
    {
      this.cur = new Pose(); this.from = new Pose(); this.tgt = new Pose();
      this.map = TRACKS.map(n => this.bones[def.bi[n]]);
      for (const [S, sg] of [['L', 1], ['R', -1]]) {
        const z = (n, a) => this.bone(n + S).quaternion.setFromAxisAngle(Z, -a * sg);
        z('fingers', 0.45); z('fingers2', 0.55); z('index', 0.35); z('index2', 0.45);
        this.bone('thumb' + S).quaternion.setFromEuler(new THREE.Euler(0.15, 0.25 * sg, 0));
        if (def.marks?.muzzle) { z('fingers', 1.2); z('fingers2', 1.2); z('index', 0.9); z('index2', 0.9); }
      }
    }
  }
  bone(n) { return this.f.bone(n); }
  act(clip) { if (lib.clips[clip]) this.oneShot = { clip, t: 0 }; }

  // s: { speed, pose, talk, mouth, face, look, lookUp, seat, still, line, mood, gesture, listen, ... }
  update(dt, s) {
    this.t += dt;
    const sp = s.speed || 0;
    this.sp = this.init ? damp(this.sp, sp, 12, dt) : sp;
    const mv = clamp((sp - 0.1) / 0.5, 0, 1);
    this.move = this.init ? damp(this.move, mv, 12, dt) : mv;
    this.talkW = damp(this.talkW, s.talk ? 1 : 0, 4, dt);
    this.lookA = damp(this.lookA, clamp(s.look || 0, -1.1, 1.1), 5, dt);
    this.lookP = damp(this.lookP, clamp(s.lookUp || 0, -0.5, 0.5), 5, dt);
    this.human(dt, s);
    this.init = true;
  }

  human(dt, s) {
    const P = this.tgt, L = this.hip;
    let pose = s.pose || 'idle'; if (this.move > 0.5 && !AIR.has(pose)) pose = 'idle';
    let key = pose, lift = 0;
    if (this.oneShot) { this.oneShot.t += dt; if (this.oneShot.t > clipLength(this.oneShot.clip)) this.oneShot = null; else key = '!' + this.oneShot.clip; }
    if (key !== this.state) { if (this.init) { this.from.copy(this.cur); this.fade = 0; this.fadeT = this.oneShot ? 0.1 : AIR.has(pose) ? 0.25 : 0.35; } else this.fade = 1; this.state = key; this.stateT = 0; }
    this.stateT += dt;
    if (this.oneShot) lib.sample(this.oneShot.clip, this.oneShot.t, P);
    else if (pose === 'idle') {
      lib.sample(this.o.idle || 'idle', this.t, P);
      if (this.talkW > 0.01) P.blend(lib.sample('talk', this.t, TMP), this.talkW * 0.8);
      if (this.move > 0.01) {
        const v = this.sp / (L * this.scale), walk = this.o.walk || 'walk';
        const k = clamp((v - 2.0) / 1.4, 0, 1), k2 = clamp((v - 4.2) / 1.8, 0, 1);
        const a = lib.clips[walk], b = lib.clips[k2 > 0 ? 'run' : 'jog'];
        const stride = lerp(GAIT.walk * a.dur, lerp(GAIT.jog * lib.clips.jog.dur, GAIT.run * lib.clips.run.dur, k2), k);
        this.phase += dt * clamp(v, 0.8, 8) / stride;
        lib.sample(walk, this.phase * a.dur, TMP);
        if (k > 0.01) { lib.sample('jog', this.phase * lib.clips.jog.dur, TMP2); if (k2 > 0.01) TMP2.blend(lib.sample('run', this.phase * b.dur, TMP3), k2); TMP.blend(TMP2, k); }
        P.blend(TMP, this.move);
        rot(P, 'spine', 1, 0, 0, clamp((s.speed - this.sp) * 0.05, -0.08, 0.12));
      }
    } else if (pose === 'sit') {
      lib.sample('sit', this.t, P); if (this.talkW > 0.01) P.blend(lib.sample('sittalk', this.t, TMP), this.talkW * 0.8);
      P.root[2] += 0.3; lift = (s.seat ?? 0.46) / this.scale - 0.59 * L + 0.1 * L;
    } else if (POSES[pose]) {
      P.copy(POSES[pose]);
      const br = Math.sin(this.t * 1.6);
      if (pose !== 'stiff') rot(P, 'chest', 1, 0, 0, br * 0.02);
      if (pose === 'lie') lift = (s.seat || 0) / this.scale;
      if (pose === 'float') { P.root[1] += Math.sin(this.t * 1.2) * 0.06; rot(P, 'upperArmL', 0, 0, 1, br * 0.05); rot(P, 'upperArmR', 0, 0, 1, -br * 0.05); rot(P, 'thighL', 1, 0, 0, br * 0.06); rot(P, 'thighR', 1, 0, 0, -br * 0.06); if (this.talkW > 0.01) P.blend(lib.sample('talk', this.t, TMP), this.talkW * 0.6, UPPER); }
      if (pose === 'haul') { const k = Math.sin(this.t * 5) * 0.1; rot(P, 'upperArmL', 1, 0, 0, k); rot(P, 'upperArmR', 1, 0, 0, -k); }
      if (pose === 'cheer') { rot(P, 'upperArmL', 0, 0, 1, Math.sin(this.t * 8) * 0.15); rot(P, 'upperArmR', 0, 0, 1, -Math.sin(this.t * 8) * 0.15); }
      if (pose === 'aim') { rot(P, 'thighL', 1, 0, 0, br * 0.08); rot(P, 'thighR', 1, 0, 0, -br * 0.08); rot(P, 'upperArmR', 0, 0, 1, (s.kick || 0) * Math.sin(this.t * 40) * 0.03); }
      if (pose === 'dive') { rot(P, 'thighL', 1, 0, 0, br * 0.06); rot(P, 'thighR', 1, 0, 0, -br * 0.06); }
      if (pose === 'guard') { rot(P, 'chest', 0, 1, 0, Math.sin(this.t * 5) * 0.06); rot(P, 'spine', 1, 0, 0, Math.sin(this.t * 6) * 0.03); }
      if (pose === 'pull') { const k = Math.sin(this.t * 5) * 0.12; rot(P, 'upperArmL', 1, 0, 0, k); rot(P, 'upperArmR', 1, 0, 0, k); rot(P, 'spine', 1, 0, 0, k * 0.4); }
      if (pose === 'brace') rot(P, 'chest', 0, 1, 0, Math.sin(this.t * 9) * 0.03);
      if (pose === 'tend') rot(P, 'foreArmR', 1, 0, 0, Math.sin(this.t * 4) * 0.15);
      if (UPPER_ONLY.has(pose)) { lib.sample('idle', this.t, TMP); TMP.blend(P, 1, UPPER); P.copy(TMP); }
    } else if (pose === 'kneel') { // the clip hops at its start; sway through the settled part
      lib.sample(pose, 1.7 + Math.sin(this.t * 0.6) * 0.7, P); rot(P, 'chest', 1, 0, 0, Math.sin(this.t * 1.6) * 0.02);
    } else lib.sample(pose, this.t, P);
    if (pose !== 'lie' && pose !== 'stiff' && pose !== 'dive') {
      rot(P, 'neck', 0, 1, 0, this.lookA * 0.4); rot(P, 'head', 0, 1, 0, this.lookA * 0.6);
      rot(P, 'head', 1, 0, 0, -this.lookP + (s.talk ? Math.sin(this.t * 5) * 0.03 * (s.mouth || 0.3) : 0));
    }
    this.fade = this.init ? Math.min(1, this.fade + dt / this.fadeT) : 1;
    this.cur.copy(P); if (this.fade < 1) this.cur.blend(this.from, 1 - smooth(this.fade));
    this.lift = this.init ? damp(this.lift, lift, 10, dt) : lift;
    const q = this.cur.q, r = this.cur.root;
    for (let i = 0; i < this.map.length; i++) this.map[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]);
    this.bones[0].position.set(r[0] * L, r[1] * L + this.lift, r[2] * L + this.def.J[2]);
  }
  dispose() {}
}
