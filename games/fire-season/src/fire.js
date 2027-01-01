import { T } from './tuning.js';
import { G, W, H, N, FUEL, idx, inside, flammable } from './map.js';

export const S = { CLEAR: 0, BURN: 1, BURNT: 2, OUT: 3 };
export const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

// Wind angle is the direction the wind blows TOWARD, in radians, screen space (y down).
export function windFactor(dx, dy, wind) {
  const len = Math.hypot(dx, dy);
  const c = (dx * wind.x + dy * wind.y) / len;
  const s = wind.str;
  // Exponential head-to-back ratio, the classic elliptical fire shape.
  const head = 1 + T.windPush * s;
  const k = Math.log(head / T.backBurn) / 2;
  return head * Math.exp(k * (c - 1) * (0.55 + 0.45 * Math.min(1, s)));
}

export function makeWind(angle, str) {
  return { angle, str, x: Math.cos(angle), y: Math.sin(angle) };
}

export class Fire {
  constructor(map) {
    this.map = map;
    this.ground = map.ground;
    this.state = new Uint8Array(N);
    this.fuel = new Float32Array(N).fill(1);
    this.reduced = new Uint8Array(N);
    this.heat = new Float32Array(N);
    this.life = new Float32Array(N);
    this.span = new Float32Array(N);
    this.hp = new Float32Array(N);
    this.power = new Float32Array(N);
    this.wet = new Float32Array(N);
    this.retard = new Float32Array(N);
    this.scar = new Float32Array(N);
    this.owner = new Int16Array(N).fill(-1);
    this.push = new Float32Array(N);
    this.pushBy = new Int16Array(N);
    this.touched = [];
    this.burning = [];
    this.wind = makeWind(0, 0.5);
    this.rating = 0;
    this.mul = 1;
    this.version = 0;
    this.setWind(this.wind);
  }

  setWind(w) {
    this.wind = w;
    this.wf = DIRS.map(([dx, dy]) => windFactor(dx, dy, w) / (dx && dy ? T.diagCost : 1));
  }

  // Graded trails hold a grass fire; on worse days they only slow it.
  passable(i) {
    const g = this.ground[i];
    if (g === G.TRAIL) {
      const t = this.map.trails[this.map.trailOf[i]];
      return t.cond === 0 || (t.cond === 1 && this.rating >= 1) || (t.cond === 2 && this.rating >= 2);
    }
    return flammable(g);
  }

  canBurn(i) {
    return this.state[i] === S.CLEAR && this.wet[i] <= 0 && this.retard[i] <= 0 && this.fuel[i] > 0.05 && this.passable(i);
  }

  spec(i) {
    return FUEL[this.ground[i]] || TRAIL_FUEL;
  }

  speedInto(i) {
    let v = this.spec(i).speed * (0.45 + 0.55 * this.fuel[i]);
    if (this.reduced[i]) v *= T.reducedSpread;
    if (this.ground[i] === G.TRAIL) v *= [0.9, 0.6, 0.35][this.map.trails[this.map.trailOf[i]].cond];
    return v;
  }

  ignite(i, owner = 0) {
    if (!this.canBurn(i)) return false;
    const f = this.spec(i);
    const red = this.reduced[i] ? T.reducedPower : 1;
    this.state[i] = S.BURN;
    this.power[i] = f.power * red * (0.5 + 0.5 * this.fuel[i]) * T.ratingPower[this.rating];
    this.span[i] = this.life[i] = f.burn * (this.reduced[i] ? 0.6 : 1) * (0.6 + 0.4 * this.fuel[i]);
    this.hp[i] = 0.55 + this.power[i] * 0.75;
    this.heat[i] = 0;
    this.owner[i] = owner;
    this.burning.push(i);
    this.version++;
    return true;
  }

  // Returns true when this put the cell out.
  douse(i, amount, wet = T.wetSec) {
    if (this.state[i] === S.BURN) {
      this.hp[i] -= amount;
      if (this.hp[i] > 0) return false;
      this.state[i] = S.OUT;
      this.scar[i] = Math.max(this.scar[i], 0.35 + 0.5 * (1 - this.life[i] / this.span[i]));
      this.wet[i] = wet;
      this.version++;
      return true;
    }
    if (wet > 0 && this.state[i] === S.CLEAR) {
      this.wet[i] = Math.max(this.wet[i], wet);
      this.heat[i] = 0;
    }
    return false;
  }

  barrier(i) {
    return !this.passable(i) || this.retard[i] > 0;
  }

  rate() {
    return T.spreadPerSec * T.ratingSpread[this.rating] * this.mul;
  }

  step(dt, onIgnite) {
    const { wet, retard, heat } = this;
    for (let i = 0; i < N; i++) {
      if (wet[i] > 0) wet[i] = Math.max(0, wet[i] - dt);
      if (retard[i] > 0) retard[i] = Math.max(0, retard[i] - dt);
      if (heat[i] > 0) heat[i] = Math.max(0, heat[i] - T.heatDecayPerSec * dt);
    }
    const base = this.rate() * dt;
    const touched = this.touched;
    touched.length = 0;
    const list = this.burning;
    let n = 0;
    for (let k = 0; k < list.length; k++) {
      const i = list[k];
      if (this.state[i] !== S.BURN) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.state[i] = S.BURNT;
        this.scar[i] = 1;
        this.version++;
        continue;
      }
      list[n++] = i;
      const x = i % W, y = (i / W) | 0;
      const src = base * (0.55 + 0.45 * Math.min(1.4, this.power[i])) * (this.hp[i] < 0.5 ? 0.6 : 1);
      for (let d = 0; d < 8; d++) {
        const dx = DIRS[d][0], dy = DIRS[d][1];
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const t = ny * W + nx;
        if (this.state[t] !== S.CLEAR || !this.canBurn(t)) continue;
        if (dx && dy && (this.barrier(y * W + nx) || this.barrier(ny * W + x))) continue;
        const slope = 1 + (this.map.height[t] - this.map.height[i]) * 3;
        const v = src * this.wf[d] * this.speedInto(t) * Math.max(0.7, Math.min(1.4, slope));
        if (this.push[t] === 0) { touched.push(t); this.push[t] = v; this.pushBy[t] = this.owner[i]; }
        else if (v > this.push[t]) { this.push[t] = v + this.push[t] * 0.15; this.pushBy[t] = this.owner[i]; }
        else this.push[t] += v * 0.15;
      }
    }
    list.length = n;
    for (const t of touched) {
      heat[t] += this.push[t] + T.heatDecayPerSec * dt;
      this.push[t] = 0;
      if (heat[t] >= 1 && this.ignite(t, this.pushBy[t])) onIgnite?.(t);
    }
  }

  clearAll() {
    for (const i of this.burning) if (this.state[i] === S.BURN) { this.state[i] = S.OUT; this.scar[i] = Math.max(this.scar[i], 0.6); }
    this.burning.length = 0;
    this.heat.fill(0);
    this.version++;
  }

  // Overnight: scars fade to a lighter fuel load so the same country stays in play.
  overnight() {
    this.clearAll();
    for (let i = 0; i < N; i++) {
      if (this.state[i] !== S.CLEAR) {
        this.fuel[i] = Math.min(this.fuel[i], T.regrowFuel);
        this.state[i] = S.CLEAR;
      } else if (this.fuel[i] < 1 && !this.reduced[i]) this.fuel[i] = Math.min(1, this.fuel[i] + 0.15);
      this.scar[i] *= 0.55;
      if (this.scar[i] < 0.12) this.scar[i] = 0;
    }
    this.wet.fill(0);
    this.retard.fill(0);
    this.owner.fill(-1);
    this.version++;
  }

  count(filter) {
    let c = 0;
    for (const i of this.burning) if (this.state[i] === S.BURN && (!filter || filter(i))) c++;
    return c;
  }

  // Arrival-time estimate in seconds for the forecast overlay (Dial-bucketed Dijkstra).
  forecast(horizon = T.forecastSec, out = new Float32Array(N)) {
    out.fill(Infinity);
    const buckets = 64, per = horizon / buckets;
    const q = Array.from({ length: buckets + 1 }, () => []);
    for (const i of this.burning) if (this.state[i] === S.BURN) { out[i] = 0; q[0].push(i); }
    const base = this.rate();
    for (let b = 0; b <= buckets; b++) {
      for (const i of q[b]) {
        if (out[i] < b * per - per) continue;
        const x = i % W, y = (i / W) | 0;
        const p = this.state[i] === S.BURN ? this.power[i] : this.spec(i).power * (this.reduced[i] ? T.reducedPower : 1) * T.ratingPower[this.rating];
        const src = base * (0.55 + 0.45 * Math.min(1.4, p)) * 1.15;
        for (let d = 0; d < 8; d++) {
          const [dx, dy] = DIRS[d];
          const nx = x + dx, ny = y + dy;
          if (!inside(nx, ny)) continue;
          const t = idx(nx, ny);
          if (this.state[t] !== S.CLEAR || this.retard[t] > 0 || this.fuel[t] <= 0.05 || !this.passable(t)) continue;
          if (dx && dy && (this.barrier(idx(nx, y)) || this.barrier(idx(x, ny)))) continue;
          const cost = (1 - Math.min(0.95, this.heat[t])) / (src * this.wf[d] * this.speedInto(t));
          const at = Math.max(out[i], this.wet[t]) + cost;
          if (at < out[t] && at <= horizon) { out[t] = at; q[Math.min(buckets, Math.floor(at / per))].push(t); }
        }
      }
    }
    return out;
  }
}
const TRAIL_FUEL = { name: 'Overgrown trail', speed: 0.9, burn: 6, power: 0.5 };
