// Cosmetic destruction around a fight. It draws on a random stream of its own, so the fight itself
// plays out exactly as before. view/wreck.js draws the craters and the debris.
import { rng, norm, sub, madd, dist } from '../../core/util.js';

/**
 * Start collecting damage.
 *   kind(hit)   what a wall is made of ('plaster', 'wood', 'tile')
 *   ok(hit)     whether a crater may be left there
 *   floor, lift, owner, seed
 * Returns { hit(p, n, k, kind, o), strike(h, k), shoot(from, to, k), burst(from, to, n), inView(), near(p, max), listen(), r }.
 */
export function wreck(g, o = {}) {
  const r = rng(o.seed ?? 17), hits = [], floor = o.floor ?? 0;
  const prop = g.addProp('btr_wreck', { kind: 'wreck', model: 'btr-kit', pos: [0, 0, 0], size: [0.1, 0.1, 0.1], data: { kind: 'wreck', hits, floor, lift: o.lift, owner: o.owner } });
  const kindOf = h => o.kind?.(h) || (h.mat === 'wood' ? 'wood' : h.mat === 'tile' ? 'tile' : 'plaster');
  const fits = h => !!h && !!h.col && Math.abs(h.normal[1]) < 0.5 && (!o.ok || o.ok(h));
  let n = 0;
  const W = {
    r, prop, hits, kindOf,
    /** x.scar false throws debris only; x.old leaves damage from before; x.exact trusts `p` to lie on the drawn wall. */
    hit(p, nrm, k = 1, kind = 'plaster', x = {}) {
      // Rounds landing in an existing crater throw more debris without stacking another.
      const scar = x.scar !== false && !hits.some(h => h.scar && dist(h.p, p) < 0.2 * (h.k + k));
      hits.push({ p: [...p], n: [...nrm], k, kind, scar, t: g.time, old: !!x.old, exact: !!x.exact });
      if (x.old || g.quick) return W;
      const at = madd(p, nrm, 0.05); n++;
      g.fx('impact', { pos: at, normal: nrm, surface: kind, scale: 1 + k * 0.4, decal: !scar });
      if (n % 3 === 0 || k > 1.4) g.fx('dust', { pos: madd(p, nrm, 0.2), dir: nrm, surface: kind, scale: 0.5 + k * 0.4, opacity: 0.3, count: 3, dur: 1.6 });
      if (kind === 'wood' && n % 2 === 0) g.fx('splinters', { pos: at, dir: nrm, count: Math.round(8 * k), scale: 0.6 });
      else if (k >= 1.3) g.fx('debris', { pos: at, dir: nrm, surface: kind, count: Math.round(4 * k), scale: 0.5 + k * 0.2 });
      return W;
    },
    strike(h, k = 1) { if (!fits(h)) return null; W.hit(h.pos, h.normal, k, kindOf(h)); return h; },
    /** The wall a round from `from` through `to` would strike. */
    shoot(from, to, k = 1, spread = 0.5) {
      const t = [to[0] + r.range(-spread, spread), to[1] + r.range(-spread, spread) * 0.7, to[2] + r.range(-spread, spread)];
      return W.strike(g.world.raycast(from, norm(sub(t, from)), 16, 'shot'), k);
    },
    /** A burst walked across the wall behind `to`. */
    burst(from, to, count = 4, k = 0.8) {
      const a = [r.range(-1, 1), r.range(-0.3, 0.5), r.range(-1, 1)];
      for (let i = 0; i < count; i++) g.after(i * 0.07, () => W.shoot(from, madd(to, a, i * 0.3), k * (i ? 0.5 + r() ** 3 * 0.9 : 0.8 + r() * 0.5), 0.12));
    },
    /** A point on a wall the camera can see, at fighting height. */
    inView(y0 = 0.6, y1 = 2.5) {
      const c = g.cam, d = sub(c.look, c.pos), yaw = Math.atan2(d[0], d[2]);
      // Prefer a stretch that is still whole.
      let best = null, room = -1;
      for (let i = 0; i < 8; i++) {
        const a = yaw + r.range(-0.6, 0.6), h = g.world.raycast([c.pos[0], floor + r.range(y0, y1), c.pos[2]], [Math.sin(a), 0, Math.cos(a)], 16, 'shot');
        if (!fits(h)) continue;
        let d = 2; for (const o of hits) if (o.scar) d = Math.min(d, dist(o.p, h.pos));
        if (d > room) { room = d; best = h; }
        if (d > 0.9) break;
      }
      return best;
    },
    /** The nearest wall around `p`. */
    near(p, max = 3) {
      let best = null;
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, h = g.world.raycast(p, [Math.sin(a), 0, Math.cos(a)], max, 'shot'); if (fits(h) && (!best || h.t < best.t)) best = h; }
      return best;
    },
    /** Leave damage where real rounds strike, at most one every `gap` seconds. Returns the release. */
    listen(gap = 0.25, k = 0.9) {
      let last = -1;
      return g.on('shot', e => {
        if (g.quick || !e.pos || !e.dir || g.time - last < gap) return;
        if (W.strike(g.world.raycast(e.pos, norm(e.dir), 20, 'shot'), k * r.range(0.6, 1.3))) last = g.time;
      });
    },
  };
  return W;
}
