// Routes for driving, skating, boating and flying. s runs along the route, x across it (right is positive).
import { rng } from './util.js';

// lanes, lane width, curvature, traffic density, traffic mix, obstacle mix
export const ROUTES = {
  strip: { lanes: 4, w: 3.8, curve: 0.0016, traffic: 1, cars: ['sedan', 'sedan', 'taxi', 'suv', 'van', 'coupe', 'pickup', 'semi'], obs: ['cone', 'barrier'] },
  freeway: { lanes: 5, w: 3.8, curve: 0.0012, traffic: 1.2, cars: ['sedan', 'suv', 'semi', 'van', 'coupe', 'pickup', 'semi'], obs: ['cone', 'barrier'] },
  burbclave: { lanes: 3, w: 3.6, curve: 0.004, traffic: 0.45, cars: ['sedan', 'suv', 'van'], obs: ['hydrant', 'cone', 'hedge'] },
  columns: { lanes: 3, w: 3.6, curve: 0.003, traffic: 0.3, cars: ['sedan', 'suv'], obs: ['hydrant', 'hedge'] },
  compton: { lanes: 4, w: 3.8, curve: 0.0015, traffic: 0.6, cars: ['sedan', 'pickup', 'van', 'suv'], obs: ['barrel', 'barrier', 'crate'] },
  chinatown: { lanes: 4, w: 3.6, curve: 0.002, traffic: 0.7, cars: ['sedan', 'taxi', 'van', 'cop'], obs: ['cone', 'crate'] },
  canyon: { lanes: 3, w: 3.6, curve: 0.006, traffic: 0, cars: [], obs: ['rock', 'log', 'barrel'] },
  zone: { lanes: 4, w: 4.5, curve: 0.003, traffic: 0, cars: [], obs: ['barrel', 'crate', 'wreck', 'fence'] },
  docks: { lanes: 3, w: 4, curve: 0.005, traffic: 0, cars: [], obs: ['crate', 'barrel', 'barrier'] },
  alcan: { lanes: 4, w: 3.8, curve: 0.0025, traffic: 1, cars: ['bago', 'bago', 'pickup', 'suv', 'van', 'semi'], obs: ['cone', 'log'] },
  street: { lanes: 6, w: 5, curve: 0.0006, traffic: 0.7, cars: ['metabike', 'monolith', 'metabike'], obs: ['pylon'] },
  void: { lanes: 6, w: 5, curve: 0.0015, traffic: 0, cars: [], obs: ['pylon'] },
  desert: { lanes: 5, w: 5, curve: 0.002, traffic: 0, cars: [], obs: ['rock', 'cactus', 'fence'] },
  runway: { lanes: 5, w: 5, curve: 0.0005, traffic: 0.25, cars: ['sedan', 'van'], obs: ['cone', 'barrier', 'crate'] },
  sea: { lanes: 6, w: 7, curve: 0.0015, traffic: 0.35, cars: ['sampan', 'speedboat', 'junk'], obs: ['buoy', 'debris'] },
  canals: { lanes: 4, w: 5, curve: 0.004, traffic: 0.3, cars: ['sampan', 'kayak'], obs: ['debris', 'buoy'] },
  basin: { lanes: 1, w: 80, curve: 0.001, traffic: 0, cars: [], obs: [] },
};
// half width, half length, height, soft (smashes through)
export const SIZE = {
  sedan: [0.95, 2.3, 1.45], cop: [0.95, 2.3, 1.5], taxi: [0.95, 2.3, 1.5], suv: [1, 2.4, 1.8], van: [1, 2.5, 2], coupe: [0.95, 2.2, 1.3], pickup: [1, 2.7, 1.85],
  semi: [1.3, 7, 4], bago: [1.25, 4.5, 3.3], olds: [1, 2.7, 1.45], pizza: [1, 2.35, 1.25], ngvan: [1.6, 4.1, 3.2], bike: [0.4, 1.1, 1.3], metabike: [0.4, 1.2, 1.2],
  chopper: [0.9, 1.5, 1.4], fido: [0.4, 0.9, 1.1], plank: [0.35, 0.5, 1.6], jet: [4, 8, 5],
  kowloon: [3.5, 15, 8], liferaft: [2.3, 2.3, 2.5], yacht: [2.3, 8, 5], zodiac: [1.2, 2.4, 1.2], sampan: [1.4, 4.5, 2.2], speedboat: [1.3, 4, 1.6], junk: [2.7, 9, 6], kayak: [0.4, 2.5, 1],
  cone: [0.3, 0.3, 0.7, 1], barrier: [0.5, 1.9, 0.85], hydrant: [0.3, 0.3, 0.8], hedge: [1.2, 0.5, 1.1, 1], barrel: [0.35, 0.35, 0.9], crate: [0.55, 0.55, 1],
  rock: [0.8, 0.8, 0.9], log: [1.4, 0.3, 0.5], wreck: [1, 2.2, 1.4], fence: [2, 0.15, 1.6, 1], pylon: [0.6, 0.6, 6], monolith: [1.2, 1.2, 4], cactus: [0.5, 0.5, 3],
  buoy: [0.8, 0.8, 2], debris: [1.3, 1.3, 0.6], ramp: [1.6, 2.5, 1], wire: [20, 0.1, 2],
};

export const STEP = 4;
export class Track {
  constructor(kind, len, seed = 1, o = {}) {
    const def = this.def = ROUTES[kind] || ROUTES.strip;
    this.kind = kind; this.len = len; this.lanes = o.lanes || def.lanes; this.lw = o.w || def.w; this.half = this.lanes * this.lw / 2;
    const R = rng(seed), n = Math.ceil((len + 700) / STEP) + 1;
    this.s0 = -200; this.n = n + 50;
    this.px = new Float32Array(this.n); this.pz = new Float32Array(this.n); this.ph = new Float32Array(this.n); this.pk = new Float32Array(this.n);
    const curve = (o.curve ?? def.curve);
    // alternating bends that keep the heading near zero
    let k = 0, target = 0, left = 150, h = 0, x = 0, z = 200;
    for (let i = 0; i < this.n; i++) {
      const s = this.s0 + i * STEP;
      if ((left -= STEP) <= 0 && s > 0) {
        left = R.range(120, 320);
        target = R() < 0.3 ? 0 : R.range(0.4, 1) * curve * (Math.abs(h) > 0.35 ? -Math.sign(h) : R() < 0.5 ? -1 : 1);
        if (s > len - 150) target = 0;
      }
      k += (target - k) * 0.06; h += k * STEP;
      this.px[i] = x; this.pz[i] = z; this.ph[i] = h; this.pk[i] = k;
      x += Math.sin(h) * STEP; z -= Math.cos(h) * STEP;
    }
  }
  // World position. Heading h turns toward +x.
  at(s, x = 0, out = {}) {
    const f = Math.max(0, Math.min(this.n - 1.001, (s - this.s0) / STEP)), i = f | 0, u = f - i;
    const h = this.ph[i] + (this.ph[i + 1] - this.ph[i]) * u;
    out.x = this.px[i] + (this.px[i + 1] - this.px[i]) * u + Math.cos(h) * x;
    out.z = this.pz[i] + (this.pz[i + 1] - this.pz[i]) * u + Math.sin(h) * x;
    out.h = h; out.k = this.pk[i];
    return out;
  }
  lane(i) { return (i - (this.lanes - 1) / 2) * this.lw; }
  laneOf(x) { return Math.max(0, Math.min(this.lanes - 1, Math.round(x / this.lw + (this.lanes - 1) / 2))); }
}
