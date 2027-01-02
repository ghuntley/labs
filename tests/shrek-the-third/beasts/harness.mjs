// Drives figures in node without a renderer.
import * as THREE from '../../../games/shrek-the-third/vendor/three.module.min.js';
import { createCast } from '../../../games/shrek-the-third/app/cast.js';
import { CAST, CLIPS } from '../../../games/shrek-the-third/core/vocab.js';

export const fakeR = (detail = 1) => ({ THREE, q: { detail, crowd: 1, shadows: 0 }, settings: { flash: 1, motion: 1 }, shade: m => m, capture: true });
export const makeCast = (detail = 1) => createCast(fakeR(detail));

export function actor(id, o = {}) {
  const [cast, costume] = id.split(':'), def = CAST[cast], scale = o.scale || 1;
  return { id: o.id || cast, uid: 1, cast, costume: costume || def[3][0], body: def[2], height: def[1] * scale, radius: 0.3, pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, pitch: 0, roll: 0,
    base: 'idle', act: null, speed: 0, moveDir: [0, 0, 1], grounded: true, sneak: false, mode: 'ground', visible: true, lookAt: null, lookPoint() { return this.lookAt; },
    face: 'neutral', faceW: 1, talk: 0, speaking: null, fx: {}, squash: 0, ik: {}, flinch: null, scale, data: { still: true }, held: {}, seed: 1, alive: true, timeScale: 1, mount: null, ...o };
}

let seq = 0;
export function play(a, clip, o = {}) { const m = CLIPS[clip]; a.act = { clip, t: 0, dur: m.dur, speed: 1, hold: m.hold, loop: false, upper: m.upper, fade: 0.12, seq: ++seq, hits: m.hits, ...o }; return a.act; }

export function spawn(K, id, o = {}) {
  const a = actor(id, o), f = K.create(id, { seed: a.seed, actor: a, lod: 0 });
  if (f.standIn) throw new Error(`${id} fell back to the stand-in`);
  const ctx = { ground: () => 0, dist: 2, held: {}, ...(o.ctx || {}) };
  const step = (sec = 1 / 30, dt = 1 / 30) => {
    for (let t = 0; t < sec - 1e-6; t += dt) {
      if (a.act) { a.act.t += dt * a.act.speed; if (a.act.t >= a.act.dur) { if (a.act.hold) a.act.t = a.act.dur; else a.act = null; } }
      f.root.position.fromArray(a.pos); f.root.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ');
      f.update(dt, a, ctx);
    }
    f.root.updateMatrixWorld(true);
  };
  const at = n => (f.bones[n] || f.socket(n)).getWorldPosition(new THREE.Vector3());
  return { a, f, ctx, step, at };
}
