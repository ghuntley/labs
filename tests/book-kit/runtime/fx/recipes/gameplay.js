import { card, arr, mul, add, norm } from '../draw.js';
import { sat, vec } from '../util.js';

const STYLES = { danger: [0, [1, 0.12, 0.05]], ally: [1, [0.15, 0.8, 0.35]], objective: [2, [1, 0.7, 0.15]], arcane: [3, [0.6, 0.25, 1]], tech: [4, [0.15, 0.65, 1]] };
const SHAPES = { circle: 0, ring: 1, cone: 2, line: 3, rect: 4 };

export function drawArea(e, fx, progress, alpha) { return draw(e, fx, progress, alpha); }
function draw(e, fx, progress, alpha) {
  const o = e.o, [st, def] = STYLES[o.style] || STYLES[e.recipe.style] || STYLES.danger, sh = SHAPES[o.shape] ?? 0;
  const c = mul(o.color != null ? e.color : def, 1.3 * e.intensity), r = e.radius;
  const p = arr(e.pos), g = fx.groundFn(p[0], p[2]); if (o.snap !== false && Number.isFinite(g) && Math.abs(p[1] - g) < 1) p[1] = g; p[1] += 0.04;
  let d = o.dir ? arr(vec(o.dir)) : e.target ? [e.to.x - p[0], 0, e.to.z - p[2]] : [0, 0, 1]; d[1] = 0; d = norm(d);
  const q = [o.inner ?? r * 0.6, st, e.age, 1], up = [0, 1, 0];
  if (sh === 2) { const L = o.length ?? r, half = (o.angle ?? 1.2) / 2, w = half >= 1.5708 ? L : L * Math.sin(half); q[0] = half; card(fx, 'telegraph', add(p, d, L / 2), up, w, L / 2, c, alpha, progress, sh, q, undefined, fx.decals, d); }
  else if (sh >= 3) {
    const L = o.length ?? (e.target ? Math.hypot(e.to.x - p[0], e.to.z - p[2]) : r * 2), w = o.width ?? (sh === 3 ? 1 : r * 2);
    card(fx, 'telegraph', sh === 3 ? add(p, d, L / 2) : p, up, w / 2, L / 2, c, alpha, progress, sh, q, undefined, fx.decals, d);
  } else card(fx, 'telegraph', p, up, r, r, c, alpha, progress, sh, q, undefined, fx.decals);
}

const common = { set: 'core', priority: 10, noCull: true, useNormal: false, aim: false, stretch: false };
export default {
  telegraph: { ...common, dur: 1.5, size: 3, style: 'danger',
    draw(e, fx) { const pr = e.o.progress ?? sat(e.age / e.dur); draw(e, fx, pr, Math.min(1, e.age * 8) * e.opacity * (e.o.progress == null && pr > 0.9 ? 1.3 : 1)); } },
  marker: { ...common, loop: true, size: 1, style: 'objective', fadeIn: 0.2, fadeOut: 0.2, draw(e, fx) { draw(e, fx, e.o.progress ?? 0, e.env * e.opacity); } },
  zone: { ...common, loop: true, size: 3, style: 'ally', fadeIn: 0.3, fadeOut: 0.3, draw(e, fx) { draw(e, fx, e.o.progress ?? 1, e.env * e.opacity * 0.8); } },
};
