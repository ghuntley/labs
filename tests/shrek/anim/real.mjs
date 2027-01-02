// Drives the animator in node on the real characters.
import { stage as castStage } from '../heroes/harness.mjs';
import { createAnimator } from '../../../games/shrek/anim/index.js';
import { load } from './harness.mjs';

export async function stage(level = 0) {
  const S = await castStage(level), lib = await load(), anim = await createAnimator({ capture: true }, lib);
  S.g.clock = 0;
  const make = async (who, o = {}) => {
    const f = await S.make(who, o), { a, fig, ctx } = f;
    if (!o.live) a.data.still = true;
    const an = anim.bind(fig, a); ctx.figure = b => figs.get(b)?.fig; figs.set(a, fig);
    const tick = (dt = 1 / 30) => { a.update(dt); fig.root.position.fromArray(a.pos); fig.root.rotation.y = a.yaw; an.update(dt, a, ctx); fig.update(dt, ctx); };
    return { a, fig, an, ctx, tick, run(sec, dt = 1 / 30) { for (let t = 0; t < sec - 1e-6; t += dt) tick(dt); }, drop() { an.dispose(); S.g.actors.delete(a.id); figs.delete(a); fig.dispose(); } };
  };
  const figs = new Map();
  return { ...S, lib, anim, make };
}
