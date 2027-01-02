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

// Share of triangles on each LOD of a part whose winding agrees with their vertex normals. Scrambled indices score near 0.5.
export function winding(p) {
  const { pos: P, nrm: N, index: I } = p;
  return p.lods.map(([o, c]) => {
    let ok = 0, n = 0;
    for (let i = o; i < o + c; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, d = I[i + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); if (l < 1e-14) continue;
      n++; if (x * (N[a] + N[b] + N[d]) + y * (N[a + 1] + N[b + 1] + N[d + 1]) + z * (N[a + 2] + N[b + 2] + N[d + 2]) > 0) ok++;
    }
    return n ? ok / n : 1;
  });
}
