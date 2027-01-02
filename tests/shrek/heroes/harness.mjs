// Builds cast figures in node for unit tests.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createCast } from '../../../games/shrek/app/cast.js';
import { Actor, clipInfo } from '../../../games/shrek/engine/actor.js';
import { CLIP_INFO } from '../../../games/shrek/anim/info.js';

export const GAME = resolve(import.meta.dirname, '../../../games/shrek');
export const bytes = async p => { const b = readFileSync(resolve(GAME, p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };

export async function stage(level = 3) {
  const R = { assets: { bytes, url: p => p }, q: { level }, settings: {}, time: 0, capture: true };
  const cast = await createCast(R);
  const g = { warn(m) { throw new Error(m); }, clip: n => clipInfo(n, CLIP_INFO), later: fn => { fn(() => {}); return Promise.resolve(); }, mouthOf: () => 0.6, world: { ground: () => ({ y: 0 }) }, actors: new Map() };
  g.spot = t => ({ pos: t.pos || t }); g.actor = a => a;
  const make = async (who, o = {}) => {
    await cast.preload([who]);
    const a = new Actor(g, who, who, { data: { calm: true }, ...o }); a.brain = () => true; g.actors.set(a.id, a);
    const fig = cast.create(who, { seed: o.seed ?? 1 }); await cast.ready(); await fig.ready;
    const ctx = { ground: (x, y, z) => g.world.ground(x, y, z)?.y ?? y, dist: 2, g, world: g.world, actor: a, held: {} };
    const run = (sec, dt = 1 / 30) => {
      for (let t = 0; t < sec - 1e-6; t += dt || 1) {
        a.update(dt); fig.root.position.fromArray(a.pos); fig.root.rotation.y = a.yaw;
        fig.animate?.(dt, a, ctx); fig.update(dt, ctx);
      }
    };
    return { a, fig, run, ctx };
  };
  return { R, cast, g, make };
}

export function finite(fig) {
  for (const n in fig.bones) { const b = fig.bones[n]; if (![...b.position.toArray(), ...b.quaternion.toArray()].every(Number.isFinite)) return n; }
  return null;
}
