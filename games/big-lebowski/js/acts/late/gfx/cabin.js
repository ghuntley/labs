// Street lights sweeping through the cabin at night.
import { bag } from './common.js';

export default function (S, g) {
  const B = bag(S), night = !!S.v.look?.night;
  let sweep = null, fill = null, t = 0;
  return {
    load() {
      if (!night) return;
      const d = g.pos('driver'), r = g.pos('rear2'), mx = (d.x + r.x) / 2, mz = (d.z + r.z) / 2;
      fill = S.v.addLight([mx, 1.25, mz - 0.6], '#a8b8e0', 0.12, 4, 'fill');
      sweep = S.v.addLight([mx, 1.6, mz], g.look === 'sodium' || g.sc.tags?.includes('taxi') ? '#ffa850' : '#ffc890', 0.3, 5, 'fill');
      sweep.home = [mx, mz, d.ry];
      B.undo(() => { S.v.removeLight(fill); S.v.removeLight(sweep); });
    },
    update(dt) {
      if (!sweep) return;
      const sp = g.vars.drive?.speed || 0; t += dt * sp;
      const u = (t % 40) / 40, [x, z, ry] = sweep.home, f = 6 - u * 12, fx = Math.sin(ry), fz = Math.cos(ry);
      sweep.p = [x + fx * f + fz * 1.6, 1.8, z + fz * f - fx * 1.6]; sweep.i = 0.5 * Math.sin(u * Math.PI) ** 2;
    },
    dispose() { B.free(); },
  };
}
