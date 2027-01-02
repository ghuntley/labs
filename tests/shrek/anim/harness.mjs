// Drives the animator in node on stand-in bodies.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createAnimator, decode, loadLibrary } from '../../../games/shrek/anim/index.js';
import { standIn } from '../../../games/shrek/app/standin.js';
import { Actor, clipInfo } from '../../../games/shrek/engine/actor.js';
import { CLIP_INFO } from '../../../games/shrek/anim/info.js';

export const load = () => loadLibrary({ bytes: async p => { const b = readFileSync(resolve(import.meta.dirname, '../../../games/shrek', p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } });
export async function stage() {
  const lib = await load(), anim = await createAnimator({}, lib);
  const g = { warn(m) { throw new Error(m); }, clip: n => clipInfo(n, CLIP_INFO), later: fn => { fn(() => {}); return Promise.resolve(); }, mouthOf: () => 0.5, world: { ground: () => ({ y: 0 }) }, actors: new Map() };
  g.spot = t => ({ pos: t.pos || t });
  const make = who => {
    const a = new Actor(g, who, who, { data: { calm: true } });
    const fig = standIn(who), an = anim.bind(fig, a);
    const run = (sec, dt = 1 / 30) => { for (let t = 0; t < sec - 1e-6; t += dt) { a.update(dt); fig.root.position.fromArray(a.pos); fig.root.rotation.y = a.yaw; fig.root.scale.setScalar(1); an.update(dt, a, { world: g.world, g, dist: 3 }); } };
    return { a, fig, an, run };
  };
  return { lib, anim, g, make };
}
