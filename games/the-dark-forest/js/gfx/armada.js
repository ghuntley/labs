// The combined fleet, drawn in its thousands, and the droplet that unmakes it.
import * as THREE from './three.js';
import { Swarm, Trail, V3, rnd } from './props.js';
import { clamp, rng } from '../util.js';

export const ARMADA = ['warship1', 'warship2', 'warship3', 'far1', 'far2', 'far3', 'wreck1', 'wreck2', 'wreck3', 'shard', 'shard2'];
const ENG = { 1: [[0, 0, -20, 1]], 2: [[0, 0, -20, 1], [-4.6, 0, -18.5, 0.6], [4.6, 0, -18.5, 0.6]], 3: [[0, 0, -19, 0.8], [-8.5, 0, -20, 0.7], [8.5, 0, -20, 0.7]] };
const DRIVE = 0x8cc0ff;

export class Armada {
  // ships: [{ x, y, z, s, m, yaw, lit, dying, seed }]
  constructor(v, ships, { near = 900, maxNear = 14, shadow = false } = {}) {
    this.v = v; this.ships = ships; this.near = v.R.q.density < 0.7 ? near * 0.6 : near; this.maxNear = v.R.q.density < 0.7 ? 6 : maxNear;
    this.hi = [1, 2, 3].map(i => new Swarm(v.root, v.K['warship' + i], this.maxNear, shadow));
    const count = [0, 0, 0]; for (const s of ships) { count[s.m - 1]++; s.state ||= 0; s.t = 0; s.seed ??= Math.random() * 100; s.pitch ??= 0; s.roll ??= 0; if (s.dying) s.burn = 1; }
    this.lo = [1, 2, 3].map(i => new Swarm(v.root, v.K['far' + i], count[i - 1]));
    this.gain = 1; this.p = V3(); this.booms = 0; this.drive = DRIVE;
  }
  // state 0 whole, 1 pierced and heating, 2 gone
  pierce(s, delay = 0.8 + Math.random() * 0.8) { if (!s || s.state) return; s.state = 1; s.t = -delay; s.dur = delay; }
  kill(s, quiet) {
    if (!s || s.state === 2) return; s.state = 2;
    if (quiet) return;
    const d = this.p.set(s.x, s.y, s.z).distanceTo(this.v.R.cam.position);
    if (this.booms++ < 4 && d < 2500) { this.v.fx.nova(this.p, 16 * s.s, 0xff8a30, true); this.v.fx.embers(this.p, 16 * s.s); }
    else { this.v.fx.emit(s.x, s.y, s.z, { color: 0xffe0b0, i: 6, s0: 30 * s.s, s1: 60 * s.s, life: 0.8 }); this.v.fx.emit(s.x, s.y, s.z, { color: 0xff6020, i: 2, s0: 20 * s.s, s1: 50 * s.s, life: 3 }); }
  }
  update(dt, t) {
    const cam = this.v.R.cam.position, G = this.v.glows, B = this.v.beams, fx = this.v.fx; let n = 0; this.booms = 0;
    for (const s of this.ships) {
      if (s.state === 2) continue;
      let heat = 0;
      if (s.state === 1) { s.t += dt; heat = clamp(1 + s.t / s.dur, 0, 1); if (s.t >= 0) { this.kill(s); continue; } }
      const dx = s.x - cam.x, dy = s.y - cam.y, dz = s.z - cam.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const close = d < this.near && n < this.maxNear; if (close) n++;
      const sw = (close ? this.hi : this.lo)[s.m - 1];
      let r = this.gain, g = this.gain, b = this.gain;
      if (s.burn) { heat = Math.max(heat, 0.35 + 0.15 * Math.sin(t * 3 + s.seed)); }
      if (heat) { r *= 1 + heat * 4; g *= 1 + heat * 0.5; b *= 1 - heat * 0.6; }
      sw.add(s.x, s.y, s.z, s.yaw, s.pitch, s.roll, s.s, r, g, b);
      const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
      if (heat) G.add(s.x - sn * 8 * s.s, s.y, s.z - c * 8 * s.s, 22 * s.s * (0.5 + heat), 0xff6020, heat * 2.2);
      if (s.burn && dt > 0 && d < 1500 && Math.random() < dt * 6) fx.emit(s.x + rnd(8 * s.s), s.y + rnd(4 * s.s), s.z + rnd(12 * s.s), { k: 2, color: 0xff7020, i: 2.5, vx: rnd(10), vy: rnd(10), vz: rnd(10), life: 1.5, s0: 4 * s.s, s1: 10 * s.s, drag: 1 });
      const lit = (s.lit || 0) * (this.power ?? 1);
      if (lit > 0.02 && s.state === 0) {
        const list = close ? ENG[s.m] : ENG[1];
        for (const [ex, ey, ez, k] of list) {
          const x = s.x + (ex * c + ez * sn) * s.s, y = s.y + ey * s.s, z = s.z + (-ex * sn + c * ez) * s.s;
          G.add(x, y, z, (5 + lit * 12) * s.s * k, this.drive, 0.8 + lit * 2.2);
          if (lit > 0.4 && d < 3000) { const L = 30 * s.s * lit * k; B.add(x, y, z, x - sn * L, y, z - c * L, 2.2 * s.s * k, this.drive, 1.8 * lit, 0.7); }
        }
      }
    }
    for (const sw of this.hi) sw.done(); for (const sw of this.lo) sw.done();
  }
}

// A block of the review formation.
export function formation({ x = 0, y = 0, z = 0, cols = 30, rows = 10, dx = 150, dz = 190, dy = 0, s = 2.5, yaw = Math.PI, lit = 0.3, seed = 1, skip } = {}) {
  const r = rng(seed), out = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const q = { x: x + (i - (cols - 1) / 2) * dx, y: y + (dy ? (j - (rows - 1) / 2) * dy : r.range(-4, 4)), z: z + (dy ? 0 : j * dz), s, m: 1 + (Math.floor(i / 4) + j) % 3, yaw, lit, seed: r() * 100, i, j };
    if (!skip?.(q)) out.push(q);
  }
  return out;
}

// The droplet hunting through a fleet in straight legs.
export class Hunter {
  constructor(v, armada, { speed = 900, width = 8, color = 0xffb070, pick, life = 1.6, pause = 0 } = {}) {
    this.pause = pause;
    this.v = v; this.A = armada; this.speed = speed; this.pick = pick; this.life = life;
    this.pos = V3(); this.tgt = null; this.trail = new Trail(v.root, 48, color, width); this.width = width; this.on = true; this.kills = 0; this.dir = V3(1, 0, 0); this.wait = 0;
  }
  choose() {
    if (this.pick) return this.pick(this);
    let best = null, bs = 1e9;
    for (const s of this.A.ships) { if (s.state || s.spare) continue; const d = Math.hypot(s.x - this.pos.x, s.y - this.pos.y, s.z - this.pos.z) + (Math.sign(s.x - this.pos.x) === Math.sign(this.dir.x) ? 0 : 200) + Math.random() * 120; if (d < bs) { bs = d; best = s; } }
    return best;
  }
  update(dt) {
    if (this.on && dt > 0) {
      let left = this.speed * dt;
      for (let k = 0; k < 4 && left > 0; k++) {
        if (this.wait > 0) { this.wait -= dt; break; }
        if (!this.tgt || this.tgt.state) this.tgt = this.choose();
        if (!this.tgt) break;
        const T = V3(this.tgt.x, this.tgt.y, this.tgt.z), d = T.distanceTo(this.pos);
        if (d > 0.01) this.dir.subVectors(T, this.pos).normalize();
        if (d <= left) { this.pos.copy(T); left -= d; this.trail.push(T.x, T.y, T.z, this.life, true); this.A.pierce(this.tgt); this.kills++; this.tgt = null; this.wait = this.pause || 0; }
        else { this.pos.addScaledVector(this.dir, left); left = 0; }
      }
      this.trail.push(this.pos.x, this.pos.y, this.pos.z, this.life);
    }
    this.trail.update(dt, this.v.R.cam.position);
    if (this.on) { const p = this.pos; this.v.glows.add(p.x, p.y, p.z, this.width * 5, 0xffc890, 5); this.v.glows.add(p.x, p.y, p.z, this.width * 1.6, 0xffffff, 8); }
  }
}

// Tumbling wreckage.
export class Debris {
  constructor(v, list, shadow = false) {
    this.v = v; this.list = list; this.sw = {};
    const count = {}; for (const q of list) count[q.m] = (count[q.m] || 0) + 1;
    for (const m in count) this.sw[m] = new Swarm(v.root, v.K[m], count[m], shadow);
  }
  update(t, range = 2500, glow = false) {
    const cam = this.v.R.cam.position;
    for (const q of this.list) {
      if (q.dead) continue;
      const d = Math.abs(q.x - cam.x) + Math.abs(q.z - cam.z); if (d > range) continue;
      const b = this.v.K[q.m].box, size = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) / 2, a = t * 0.2 + q.seed;
      this.sw[q.m].add(q.x, q.y, q.z, a, a * 0.7, q.seed, q.r / size * 1.1);
      if (glow && d < 900) this.v.glows.add(q.x, q.y, q.z, q.r * 2.2, 0xff6020, 0.5 + 0.2 * Math.sin(t * 4 + q.seed));
    }
    for (const m in this.sw) this.sw[m].done();
  }
}
