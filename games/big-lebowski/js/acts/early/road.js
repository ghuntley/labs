// Driving along a straight road toward -Z, and wrestling a runaway car. Pure, so that it can be checked headless.
import { clamp, damp } from '../../core/world.js';
import { K } from './tuning.js';

export class Cruise {
  // o: { x, z, lo, hi, v, cruise, max, ease, traffic: [{ x, z, v, len }] }
  constructor(o) {
    Object.assign(this, { x: o.x, z: o.z, lo: o.lo, hi: o.hi, cruise: o.cruise || K.driveCruiseMps, max: o.max || K.driveMaxMps, ease: o.ease || 1, traffic: o.traffic || [] });
    this.v = o.v ?? this.cruise; this.vx = 0; this.mercy = 0; this.events = [];
  }
  // inp: { x, y, held, run, thumb }. A thumb on the glass always pushes forward a little; a pad's trigger sets `run`.
  step(dt, inp = {}) {
    this.events = []; this.mercy -= dt;
    const y = inp.y || 0, boost = inp.held || ((!inp.thumb || inp.run) && y > 0.5);
    let want = y < -0.3 ? this.cruise * K.driveBrakeMul : boost ? this.max : this.cruise;
    this.v = damp(this.v, want, want < this.v ? K.driveBrakePerSec : K.driveAccelPerSec, dt);
    this.vx = damp(this.vx, (inp.x || 0) * K.driveSteerMps, K.driveSteerPerSec, dt);
    this.x += this.vx * dt; this.z -= this.v * dt;
    if (this.x < this.lo || this.x > this.hi) {
      this.x = clamp(this.x, this.lo, this.hi);
      if (Math.abs(this.vx) > 2.5 && this.mercy <= 0) { this.mercy = K.mercySec; this.v *= 0.9; this.events.push({ k: 'scrape', side: Math.sign(this.vx) }); }
      this.vx = 0;
    }
    for (const c of this.traffic) {
      c.z -= c.v * dt;
      const dz = this.z - c.z, dx = this.x - c.x, L = (c.len || 4.8) / 2 + 2.4;
      if (!c.hit && Math.abs(dz) < L * 0.92 && Math.abs(dx) < K.driveHitM) {
        c.hit = true; this.v = Math.min(this.v, c.v) * K.driveBumpKeep;
        this.vx = (dx >= 0 ? 1 : -1) * 5; c.x -= (dx >= 0 ? 1 : -1) * 0.7; c.v += 3;
        if (dz > 0) this.z = Math.max(this.z, c.z + L * 0.8);
        this.events.push({ k: 'bump', c, scored: this.mercy <= 0 }); this.mercy = K.mercySec;
      }
      if (!c.passed && dz < -L) { c.passed = true; if (!c.hit) this.events.push({ k: Math.abs(dx) < K.driveNearM ? 'near' : 'pass', c }); }
    }
    return this.events;
  }
  // The lane a careful driver would take.
  auto(lanes, prefer) {
    const look = 25 + this.v * 1.4;
    const free = x => { let m = 1e9; for (const c of this.traffic) { const dz = this.z - c.z; if (!c.hit && dz > -6 && Math.abs(c.x - x) < 2.8) m = Math.min(m, dz); } return m; };
    let best = prefer ?? this.x, score = -1e9;
    for (const l of lanes) {
      const f = Math.min(free(l), look * 1.5), s = f - Math.abs(l - this.x) * 2 - (prefer !== undefined ? Math.abs(l - prefer) * 4 : 0);
      if (s > score) { score = s; best = l; }
    }
    return { x: clamp((best - this.x) * 0.7 - this.vx * 0.12, -1, 1) };
  }
}

// Lays slower traffic ahead, never blocking every lane at once.
export function trafficPlan(rand, lanes, z0, z1, gap = K.driveGapM) {
  const out = []; let z = z0 - 90, last = -1;
  while (z > z1) {
    const n = rand() < 0.6 ? 2 : 1, used = new Set();
    for (let i = 0; i < n; i++) {
      let l = Math.floor(rand() * lanes.length); if (l === last && !i) l = (l + 1 + Math.floor(rand() * 2)) % lanes.length;
      if (used.has(l)) l = (l + 2) % lanes.length; used.add(l); if (!i) last = l;
      out.push({ x: lanes[l], z: z - i * 12, v: K.driveTrafficMps + rand() * 3 });
    }
    z -= gap * (0.8 + rand() * 0.4);
  }
  return out;
}

// A car nobody is really steering. `pos` runs -1..1 across the road.
export class Wrestle {
  constructor(o = {}) { this.pos = o.pos || 0.3; this.vel = 0.4; this.t = 0; this.ease = o.ease || 1; this.out = 0; this.next = 1.2; this.side = -1; this.rand = o.rand || Math.random; this.zone = clamp(K.wrestleZone * (o.window || 1), 0.3, 0.75); }
  step(dt, x = 0) {
    this.t += dt; let jolt = 0;
    const hard = 0.7 + 0.6 * Math.min(1, this.t / K.wrestleSec);
    if ((this.next -= dt) <= 0) { this.next = K.wrestleJoltSec * (0.8 + this.rand() * 0.5); this.side = Math.abs(this.pos) > 0.6 ? -Math.sign(this.pos) : this.rand() < 0.6 ? -this.side : this.side; jolt = this.side; this.vel += this.side * K.wrestleJolt * hard / this.ease; }
    const pull = (Math.sin(this.t * 1.1) + Math.sin(this.t * 2.3 + 1) * 0.5) * K.wrestlePullPerSec * hard / this.ease + (this.pos + 0.15 * this.side) * K.wrestleDriftPerSec / this.ease;
    this.vel += (pull + x * K.wrestlePushPerSec) * dt; this.vel *= Math.exp(-K.wrestleDampPerSec * dt);
    this.pos += this.vel * dt;
    if (Math.abs(this.pos) > 1) { this.pos = Math.sign(this.pos); this.vel *= -0.3; }
    const ok = Math.abs(this.pos) < this.zone; if (!ok) this.out += dt;
    return { ok, jolt };
  }
  auto() { return clamp(-this.pos * 4 - this.vel * 1.8, -1, 1); }
}
