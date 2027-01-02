// Performance: body motion, contact, expression and speech. See README.md.
import * as assets from '../core/assets.js';
import { Motion } from './motion.js';
import { Face } from './face.js';

export const loadAnims = () => assets.bytes('perform/anims.bin').then(assets.unpack).then(decodeAnims);

// Gives a Figure class its movement and expression.
export function mixin(F) {
  for (const M of [Motion, Face]) for (const k of Object.getOwnPropertyNames(M.prototype)) if (k !== 'constructor') Object.defineProperty(F.prototype, k, Object.getOwnPropertyDescriptor(M.prototype, k));
}

export function decodeAnims(a) {
  const nt = a.tracks.length, total = a.v.root.length / 3, rot = new Float32Array(total * nt * 4), root = new Float32Array(total * 3), grip = new Float32Array(total * 2);
  const Q = a.v.rot, Rt = a.v.root, G = a.v.grip;
  for (const name in a.clips) {
    const c = a.clips[name]; c.name = name; c.dur = (c.loop ? c.n : Math.max(1, c.n - 1)) / c.fps;
    for (let b = 0; b < nt; b++) for (let k = 0; k < 4; k++) {
      let v = 0; const o = c.s * nt * 4 + (b * 4 + k) * c.n;
      for (let f = 0; f < c.n; f++) { v += Q[o + f]; rot[((c.s + f) * nt + b) * 4 + k] = v / 2047; }
    }
    for (let k = 0; k < 3; k++) { let v = 0; for (let f = 0; f < c.n; f++) { v += Rt[(c.s + f) * 3 + k]; root[(c.s + f) * 3 + k] = v / 4000; } }
  }
  for (let i = 0; i < grip.length; i++) grip[i] = G[i] / 255;
  return { clips: a.clips, alias: a.alias || {}, rot, root, grip, nt, hip: a.hip, seat: a.seat };
}

// Speech and acting for a whole scene, driven by the stage.
export async function createPerform(R, { cast } = {}) {
  return {
    // Before a scene is built. info: { chapter, scene, set, game, models }
    async load(info) {},
    // Once the set and its figures stand. ctx is the stage's context (see js/view/stage.js).
    async attach(ctx) {},
    // Per figure per frame, before fig.update(dt, s). May change `s`. info: { a, g, fig, stage }
    drive(dt, s, info) {},
    // Per frame, after every figure has moved.
    update(dt, g, stage) {},
    clear() {},
    dispose() {},
  };
}
