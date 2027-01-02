// How a body moves: captured takes, acting, blending, gaze and contact.
// A Mover drives the bones of one Figure. The Figure owns the mesh, the shading and the face.
// The animator itself is in js/areas/motion/.
import * as THREE from './three.js';
import { pack } from './assets.js';
import { AnimLib, TRACKS } from '../anim.js';
import { Animator } from '../areas/motion/animator.js';
import { damp } from '../util.js';

let lib = null, more = null;
export async function loadClips() {
  if (lib) return lib;
  const pk = await pack('anims.bin');
  return lib ||= new AnimLib(pk);
}
// Takes only some scenes need.
export function loadMore() { return more ||= Promise.all([loadClips(), pack('motion/more.bin')]).then(([l, pk]) => l.add(pk)).catch(e => { more = null; console.warn(e); return lib; }); }
export const clipLength = n => (lib?.has(n) ? lib.clip(n).dur : 1);
export const clips = () => lib;

const Z = new THREE.Vector3(0, 0, 1), E = new THREE.Euler();

export class Mover {
  // f: the Figure, with def, o, bones, root, scale, height, eyeH, hip and bone(name).
  constructor(f) {
    this.f = f; this.def = f.def; this.o = f.o; this.bones = f.bones; this.scale = f.scale; this.hip = f.hip;
    const o = f.o, seed = o.seed ?? Math.random() * 10;
    this.a = new Animator(lib, f.def, { ...o, seed, scale: f.scale });
    this.map = TRACKS.map(n => this.bones[f.def.bi[n]]);
    this.fingers = ['L', 'R'].map(S => ['fingers', 'fingers2', 'index', 'index2', 'thumb', 'thumb2'].map(n => this.bone(n + S)));
    this.h = Float32Array.from([0.3, 0.24, 0.3, 0.3, 0.24, 0.3]);
    this.shapeHands(0);
  }
  get init() { return this.a.init; }
  get t() { return this.a.t; }
  get cur() { return this.a.cur; }
  get oneShot() { return this.a.oneShot; }
  bone(n) { return this.f.bone(n); }
  act(clip) { this.a.act(clip); }

  shapeHands(dt) {
    const src = this.a.init ? this.a.cur.h : this.h, grip = !!this.def.marks?.muzzle;
    for (let k = 0; k < 2; k++) {
      const g = k ? -1 : 1, F = this.fingers[k], h = this.h, i = k * 3;
      for (let j = 0; j < 3; j++) h[i + j] = grip ? 0.9 : dt ? damp(h[i + j], src[i + j], 14, dt) : src[i + j];
      const c = h[i], x = h[i + 1], th = h[i + 2];
      F[0]?.quaternion.setFromAxisAngle(Z, -(0.12 + c * 1.25) * g); F[1]?.quaternion.setFromAxisAngle(Z, -(0.15 + c * 1.35) * g);
      F[2]?.quaternion.setFromAxisAngle(Z, -(0.08 + x * 1.2) * g); F[3]?.quaternion.setFromAxisAngle(Z, -(0.1 + x * 1.3) * g);
      F[4]?.quaternion.setFromEuler(E.set(0.1 + th * 0.3, (0.15 + th * 0.45) * g, -th * 0.3 * g)); F[5]?.quaternion.setFromAxisAngle(Z, -(0.1 + th * 0.6) * g);
    }
  }

  // s: { speed, pose, talk, mouth, face, look, lookUp, seat, still, line, mood, gesture, listen, ... }
  update(dt, s) {
    const a = this.a;
    if (this.f.id && this.f.id !== a.id) a.setWho(this.f.id);
    const first = !a.init, p = a.update(dt, s), q = p.q, r = p.root, L = this.hip;
    for (let i = 0; i < this.map.length; i++) this.map[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]);
    this.bones[0].position.set(r[0] * L, r[1] * L + a.lift, r[2] * L + this.def.J[2]);
    if (!s.cheap || first) this.shapeHands(first ? 0 : dt);
  }
  dispose() {}
}
