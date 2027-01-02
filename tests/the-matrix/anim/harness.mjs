// Runs the animator headless against the real simulation.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import * as THREE from '../../../games/the-matrix/vendor/three.module.min.js';
import { createAnim } from '../../../games/the-matrix/anim/index.js';
import { Game } from '../../../games/the-matrix/core/game.js';
import { makeEnv } from '../../../games/the-matrix/core/headless.js';
import { BONES, PARENT, REST } from '../../../games/the-matrix/core/rig.js';
import { B } from '../../../games/the-matrix/anim/skeleton.js';

const GAME = resolve(import.meta.dirname, '../../../games/the-matrix');
export const assets = { buffer: async p => { const b = await readFile(resolve(GAME, p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } };
// Pacing of animator updates: a list of simulation steps per drawn frame, repeated. null draws every step.
// PACE.list = [2] is 30 fps over a 60 Hz simulation, as the game's own loop runs it.
export const PACE = { list: null };
const pacer = () => { let i = 0, left = 0, acc = 0; return (dt, last) => { if (!PACE.list) return dt; acc += dt; if (--left > 0 && !last) return -1; left = PACE.list[i++ % PACE.list.length]; const d = acc; acc = 0; return d; }; };

let shared;
export const loadAnim = () => (shared ||= createAnim({ assets, tier: 'high' }));

export function fakeFig(k = 1) {
  const bones = {}, root = new THREE.Group();
  for (const n of BONES) { const b = new THREE.Bone(); bones[n] = b; const p = PARENT[n], r = REST[n], q = p ? REST[p] : [0, 0, 0]; b.position.set((r[0] - q[0]) * k, (r[1] - q[1]) * k, (r[2] - q[2]) * k); if (p) bones[p].add(b); }
  root.add(bones.hips);
  const fig = { root, bones, rest: Object.fromEntries(BONES.map(n => [n, bones[n].position.clone()])), hipHeight: 0.98 * k, height: 1.8 * k, scale: k, face: {}, mouth: 0,
    setFace(w) { fig.face = { ...w }; }, setMouth(o, v) { fig.mouth = o; fig.vis = v; } };
  return fig;
}

export async function rig(o = {}) {
  const anim = await loadAnim();
  const set = { id: 't', floor: 0, colliders: o.colliders || [], anchors: {}, ...(o.set || {}) };
  const g = new Game(makeEnv({ sets: { t: set }, combat: null }), { headless: true, quiet: true });
  g.state = 'play'; g.lines = o.lines || {}; await g.stage('t');
  const a = g.spawn('a', o.cast || 'civilian', o.at || [0, 0, 0, 0], { seed: 3, ...(o.spawn || {}) });
  const fig = fakeFig(o.k || 1), an = anim.bind(fig, a);
  const ctx = { g, world: g.world, ground: (x, y, z) => g.world.ground(x, y, z)?.y ?? y, dist: 2, held: {} };
  const v = new THREE.Vector3(), q = new THREE.Quaternion();
  const others = [], pace = pacer();
  const R = {
    anim, g, a, fig, an, ctx, others,
    // a second animated actor in the same world
    add(id, cast = 'civilian', at = [0, 0, 1, Math.PI], spawn = {}) {
      const b = g.spawn(id, cast, at, { seed: 5 + others.length, ...spawn }), f = fakeFig(1), n = anim.bind(f, b);
      const O = { a: b, fig: f, an: n, at(bn) { f.root.updateMatrixWorld(true); f.bones[bn].getWorldPosition(v); return [v.x, v.y, v.z]; } };
      others.push(O); return O;
    },
    step(sec = 1 / 60, each, dt = 1 / 60) {
      const n = Math.max(1, Math.round(sec / dt));
      for (let i = 0; i < n; i++) {
        each?.(i * dt, dt); g.step(dt);
        const d = pace(dt, i === n - 1); if (d < 0) continue;
        fig.root.position.fromArray(a.pos); fig.root.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ');
        an.update(d, a, ctx);
        for (const O of others) { O.fig.root.position.fromArray(O.a.pos); O.fig.root.rotation.set(O.a.pitch, O.a.yaw, O.a.roll, 'YXZ'); O.an.update(d, O.a, ctx); }
        R.after?.(i, d);
      }
    },
    at(b) { fig.root.updateMatrixWorld(true); fig.bones[b].getWorldPosition(v); return [v.x, v.y, v.z]; },
    // world direction of a bone's local axis
    dir(b, ax = [0, 0, 1]) { fig.root.updateMatrixWorld(true); fig.bones[b].getWorldQuaternion(q); v.fromArray(ax).applyQuaternion(q); return [v.x, v.y, v.z]; },
    done() { an.dispose(); for (const O of others) O.an.dispose(); },
    // drive the actor directly
    drive(speed, dir = [0, 0, 1]) { a.ctrl = (act, dt) => { act.speed = speed; act.moveDir = dir; act.pos[0] += dir[0] * speed * dt; act.pos[2] += dir[2] * speed * dt; act.settle(dt); }; },
  };
  return R;
}

// Runs a scripted scene from preview/scenes.js against the real combat system, animating every actor.
export async function scene(name) {
  const anim = await loadAnim(), { runScene } = await import('./preview/scenes.js');
  const R = await runScene(name), g = R.g, live = new Map();
  const ctx = { g, world: g.world, ground: (x, y, z) => g.world.ground(x, y, z)?.y ?? y, dist: 2, held: {} }, pace = pacer();
  const S = {
    ...R, live,
    an: a => live.get(a),
    shown: a => { const an = live.get(a); return an?.actClip?.name || an?.auto?.clip.name || an?.baseKey; },
    at(a, b) { const an = live.get(a), i = B[b] * 3, w = an.sk.wp; return an.toWorld(w[i], w[i + 1], w[i + 2], [0, 0, 0], 0); },
    async step(sec, each) {
      for (let i = 0, n = Math.round(sec * 60); i < n; i++) {
        const t0 = g.time; await R.step();
        const d = pace(g.time - t0, i === n - 1); if (d < 0) continue;
        for (const a of g.actors.values()) {
          let an = live.get(a); if (!an) live.set(a, (an = anim.bind(fakeFig(), a)));
          an.fig.root.position.fromArray(a.pos); an.fig.root.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ');
          an.update(d * a.timeScale, a, ctx);
        }
        each?.(R.S.t);
      }
    },
    done() { for (const an of live.values()) an.dispose(); },
  };
  return S;
}
