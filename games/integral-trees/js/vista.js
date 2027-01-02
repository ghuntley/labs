// The living view behind the title: a slow drift past the bend of an integral tree while its creatures cross the sky.
import { Sim } from '../core/sim.js';
import { place } from '../core/places.js';
import { FOES } from '../core/tuning.js';
import { add, sub, scale, norm, cross, qlook, madd } from '../core/math.js';

export const VISTA_CAST = ['moby', 'triune', 'trikid'];

export class Vista {
  constructor() {
    this.w = place('vista'); this.sim = new Sim(this.w, { seed: 3 }); this.t = 0;
    const { start, look } = this.w.marks;
    this.eye = start; this.at = look; this.f = norm(sub(look, start)); this.rt = norm(cross(this.f, [0, 1, 0])); this.up = cross(this.rt, this.f);
    const add1 = (kind, s, path) => this.sim.spawn({ def: { ...FOES[kind], kit: [] }, team: 9, ai: 'idle', x: { kind, s, path, route: true, fixed: true, passive: true } });
    // a moby cruising far off, and a triune family circling nearer
    add1('moby', 2.2, t => this.P(0.5 + Math.cos(t * 0.02 + 2.2) * 1.1, 0.1 + Math.sin(t * 0.05) * 0.05, 1300 + Math.sin(t * 0.02 + 2.2) * 250));
    for (let i = 0; i < 3; i++) add1(i === 2 ? 'trikid' : 'triune', 1.5, t => { const a = t * 0.09 + 2.5 - i * 0.16; return this.P(0.6 + Math.cos(a) * 0.7, 0.12 + Math.sin(a * 2) * 0.12 + i * 0.05, 330 + Math.sin(a) * 90 + i * 12); });
    this.step(0);
  }
  P(x, y, d) { return madd(this.eye, norm(add(this.f, add(scale(this.rt, x * 0.55), scale(this.up, y * 0.55)))), d); }
  step(dt) {
    this.t += dt;
    for (const b of this.sim.bodies) {
      const p = b.path(this.t), v = sub(b.path(this.t + 0.5), p);
      b.p = p; b.pp = [...p]; b.v = scale(v, 2); b.q = qlook(v); b.pq = [...b.q];
    }
  }
  /** Camera for a screen of the given aspect. Tall screens centre the tree above the menu. */
  cam(aspect) {
    const t = this.t, tall = aspect < 1;
    const p = add(this.eye, add(scale(this.rt, Math.sin(t * 0.05) * 45), [0, Math.sin(t * 0.037) * 18, 0]));
    const at = tall ? add(this.at, add(scale(this.rt, 300), [0, -230, 0])) : this.at;
    return { p, at, fov: tall ? 70 : 72 };
  }
}
