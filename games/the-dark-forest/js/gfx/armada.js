// The combined fleet, drawn in its thousands, and the droplet that unmakes it.
import * as THREE from './three.js';
import { Swarm, Trail, V3, rnd } from './props.js';
import { battle } from '../areas/space/battle.js';
import { clamp, rng } from '../util.js';

export const ARMADA = ['warship1', 'warship2', 'warship3', 'space_warship1_m', 'space_warship2_m', 'space_warship3_m', 'far1', 'far2', 'far3', 'wreck1', 'wreck2', 'wreck3', 'shard', 'shard2'];
const OLD = { 1: [[0, 0, -20, 4]], 2: [[0, 0, -20, 3], [-4.6, 0, -18.5, 1.6], [4.6, 0, -18.5, 1.6]], 3: [[0, 0, -19, 2.4], [-8.5, 0, -20, 2], [8.5, 0, -20, 2]] };
const DRIVE = [0xa8c8ff, 0x9cc4ff, 0xc4d4ff];
const FR = new THREE.Frustum(), PM = new THREE.Matrix4(), SPH = new THREE.Sphere(), DIR = V3(), HIT = V3();

export class Armada {
  // ships: [{ x, y, z, s, m, yaw, lit, dying, seed }]
  constructor(v, ships, { near = 900, maxNear = 14, shadow = false, mid = 1 } = {}) {
    const den = v.R.q.density, lite = den < 0.7;
    this.v = v; this.ships = ships; this.near = near; this.B = battle(v);
    this.maxNear = lite ? Math.min(3, maxNear) : Math.min(maxNear, Math.round(10 * den));
    this.maxMid = Math.round((lite ? 20 : 56 * den) * mid);
    const count = [0, 0, 0];
    for (const s of ships) {
      count[s.m - 1]++; s.state ||= 0; s.t = 0; s.seed ??= Math.random() * 100; s.pitch ??= 0; s.roll ??= 0; if (s.dying) s.burn = 1;
      const h = (s.seed * 7.31) % 1; s.hz ??= -6 - h * 7; s.hx ??= (h - 0.5) * 3; s.stretch ??= 0.94 + ((s.seed * 3.7) % 1) * 0.14;
    }
    this.eng = [1, 2, 3].map(i => v.K['warship' + i].meta?.eng || OLD[i]);
    this.hi = [1, 2, 3].map(i => new Swarm(v.root, v.K['warship' + i], Math.min(this.maxNear, count[i - 1]), shadow));
    this.mid = [1, 2, 3].map(i => new Swarm(v.root, v.K['space_warship' + i + '_m'] || v.K['far' + i], Math.min(this.maxMid, count[i - 1])));
    this.lo = [1, 2, 3].map(i => new Swarm(v.root, v.K['far' + i], count[i - 1]));
    this.gain = 1; this.p = V3(); this.booms = 0; this.drive = null; this.order = [];
  }
  // state 0 whole, 1 pierced and heating, 2 gone
  pierce(s, delay = 0.9 + Math.random() * 0.9, dir) {
    if (!s || s.state) return; s.state = 1; s.t = -delay; s.dur = delay; s.dir = dir ? dir.clone() : null;
    if (this.B) { this.hitAt(s, HIT); if (this.B.near(s.x, s.y, s.z, 20 * s.s) > 0.02) this.B.breach(HIT, s.dir || DIR.set(1, 0, 0), 12 * s.s); }
  }
  hitAt(s, o) { const c = Math.cos(s.yaw), n = Math.sin(s.yaw); return o.set(s.x + (s.hx * c + s.hz * n) * s.s, s.y, s.z + (-s.hx * n + s.hz * c) * s.s); }
  kill(s, quiet) {
    if (!s || s.state === 2) return; s.state = 2;
    if (quiet) return;
    this.hitAt(s, this.p).lerp(HIT.set(s.x, s.y, s.z), 0.4);
    const d = this.p.distanceTo(this.v.R.cam.position);
    if (this.B) { this.B.detonate(this.p, 18 * s.s * (this.boomK || 1), { dir: s.dir, lod: this.booms++ < 3 ? 1 : 0.3 }); return; }
    if (this.booms++ < 4 && d < 2500) { this.v.fx.nova(this.p, 16 * s.s, 0xff8a30, true); this.v.fx.embers(this.p, 16 * s.s); }
    else this.v.fx.emit(s.x, s.y, s.z, { color: 0xffe0b0, i: 6, s0: 30 * s.s, s1: 60 * s.s, life: 0.8 });
  }
  update(dt, t) {
    this.booms = 0;
    for (const s of this.ships) {
      if (s.state !== 1) { s.heat = 0; continue; }
      s.t += dt; s.heat = clamp(1 + s.t / s.dur, 0.02, 1); if (s.t >= 0) this.kill(s);
    }
    // drawn once the camera has moved
    if (this.B) { this.dt = (this.queued ? this.dt : 0) + dt; this.now = t; if (!this.queued) { this.queued = true; this.B.queue.push(this); } } else this.draw(dt, t);
  }
  draw(dt, t) {
    const camO = this.v.R.cam, cam = camO.position, B = this.B, G = this.v.glows; this.queued = false;
    FR.setFromProjectionMatrix(PM.multiplyMatrices(camO.projectionMatrix, camO.matrixWorldInverse));
    const zoom = 1 / Math.tan(camO.fov * Math.PI / 360) / 1.7, O = this.order; O.length = 0;
    for (const s of this.ships) {
      if (s.state === 2) continue;
      const dx = s.x - cam.x, dy = s.y - cam.y, dz = s.z - cam.z; s.d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      s.look = 20 * s.s / Math.max(s.d, 1) * zoom;
      SPH.center.set(s.x, s.y, s.z); SPH.radius = 40 * s.s;
      if (FR.intersectsSphere(SPH) || s.d < 100 * s.s) O.push(s);
    }
    O.sort((a, b) => b.look - a.look);
    let nh = 0, nm = 0;
    for (const s of O) {
      let heat = s.heat ? 0.15 + s.heat * 0.85 : 0;
      if (s.burn) heat = Math.max(heat, (s.burnK ?? 0.32) + 0.08 * Math.sin(t * 2 + s.seed));
      let sw;
      if (s.look > 0.09 && nh < this.maxNear) { sw = this.hi[s.m - 1]; nh++; }
      else if (s.look > 0.025 && nm < this.maxMid) { sw = this.mid[s.m - 1]; nm++; }
      else sw = this.lo[s.m - 1];
      const lit = (s.lit || 0) * (this.power ?? 1) * (s.ignite ?? 1);
      sw.hull(s.x, s.y, s.z, s.yaw, s.pitch, s.roll, s.s, heat, s.seed, s.vary ?? 1, s.ports ?? 1, s.hx, 0, s.hz, s.stretch);
      const c = Math.cos(s.yaw), sn = Math.sin(s.yaw), cp = Math.cos(s.pitch), sp = Math.sin(s.pitch);
      const fx = sn * cp, fy = -sp, fz = c * cp;
      if (heat) {
        this.hitAt(s, HIT);
        if (B) {
          B.glow(HIT.x, HIT.y, HIT.z, (12 + 12 * heat) * s.s, 0xff4a10, heat * 0.35, 10 * s.s);
          if (s.state === 1) B.glow(HIT.x, HIT.y, HIT.z, 4 * s.s, 0xffb070, 1.2 * heat, 12 * s.s);
          if (dt > 0 && s.look > 0.03) {
            if (Math.random() < dt * (s.burn ? 2.5 : 8)) B.vent(HIT.x + rnd(5 * s.s), HIT.y + rnd(3 * s.s), HIT.z + rnd(6 * s.s), 4 * s.s);
            if (Math.random() < dt * 10) B.spray(HIT.x, HIT.y, HIT.z, 4, 30 * s.s, 0.25 * s.s, { life: 1.2, temp: 0.9 });
          }
        } else G.add(HIT.x, HIT.y, HIT.z, 22 * s.s * (0.5 + heat), 0xff6020, heat * 2.2);
      }
      if (lit > 0.02 && s.state === 0) {
        const list = this.eng[s.m - 1], col = this.drive ?? DRIVE[s.m - 1], many = s.look > 0.03, fl = 0.94 + 0.06 * Math.sin(t * 31 + s.seed * 10);
        for (let i = 0; i < (many ? list.length : 1); i++) {
          const [ex, ey, ez, er] = list[i], z = ez * s.stretch, k = er * s.s * (many ? 1 : 1.3);
          const x = s.x + ex * c * s.s + fx * z * s.s, y = s.y + ey * s.s + fy * z * s.s, zz = s.z - ex * sn * s.s + fz * z * s.s;
          if (B) {
            B.glow(x - fx * k * 0.4, y - fy * k * 0.4, zz - fz * k * 0.4, k * (1.3 + lit * 1.8), col, (0.4 + lit * 1.1) * fl, k);
            if (lit > 0.25 && s.look > 0.012) B.plume(x, y, zz, -fx, -fy, -fz, k * (3 + 7 * lit), k * 1.0, col, (0.3 + lit * 0.8) * fl, s.seed);
          } else G.add(x, y, zz, k * 3, col, 1 + lit * 2);
        }
      }
    }
    for (const L of [this.hi, this.mid, this.lo]) for (const sw of L) sw.done();
  }
}

// A block of the review formation. Each fleet keeps to its own squadrons.
export function formation({ x = 0, y = 0, z = 0, cols = 30, rows = 10, dx = 150, dz = 190, dy = 0, s = 2.5, yaw = Math.PI, lit = 0.3, seed = 1, skip, jitter = 0 } = {}) {
  const r = rng(seed), out = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const q = { x: x + (i - (cols - 1) / 2) * dx, y: y + (dy ? (j - (rows - 1) / 2) * dy : r.range(-4, 4)), z: z + (dy ? 0 : j * dz), s, m: 1 + (Math.floor(i / 4) + Math.floor(j / 2) + (r() < 0.15 ? 1 : 0)) % 3, yaw, lit, seed: r() * 100, i, j };
    if (jitter) { q.x += r.range(-1, 1) * jitter; q.y += r.range(-1, 1) * jitter; q.z += r.range(-1, 1) * jitter; q.s *= r.range(0.85, 1.15); q.lit *= r.range(0.75, 1.15); }
    if (!skip?.(q)) out.push(q);
  }
  return out;
}

// The droplet hunting through a fleet in straight legs.
export class Hunter {
  constructor(v, armada, { speed = 900, width = 8, color = 0xc8d8ff, pick, life = 1.6, pause = 0, dragon = false } = {}) {
    this.pause = pause; this.dragon = dragon;
    this.v = v; this.A = armada; this.speed = speed; this.pick = pick; this.life = life; this.B = battle(v);
    this.pos = V3(); this.tgt = null; this.trail = new Trail(v.root, 64, color, width, { dragon }); this.width = width; this.on = true; this.kills = 0; this.dir = V3(1, 0, 0); this.wait = 0;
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
        const T = this.A.hitAt(this.tgt, V3()), d = T.distanceTo(this.pos);
        if (d > 0.01) this.dir.subVectors(T, this.pos).normalize();
        if (d <= left) { this.pos.copy(T); left -= d; this.trail.push(T.x, T.y, T.z, this.life, true); this.A.pierce(this.tgt, undefined, this.dir); this.kills++; this.tgt = null; this.wait = this.pause || 0; }
        else { this.pos.addScaledVector(this.dir, left); left = 0; }
      }
      this.trail.push(this.pos.x, this.pos.y, this.pos.z, this.life);
      if (this.B && this.wait <= 0 && this.tgt) this.B.spray(this.pos.x, this.pos.y, this.pos.z, this.dragon ? 10 : 3, this.width * (this.dragon ? 14 : 8), this.width * 0.12, { life: this.dragon ? 1.4 : 0.6, temp: this.dragon ? 1.4 : 1.1, dir: DIR.copy(this.dir).negate(), cone: 0.7, stretch: 0.08, drag: 1.5 });
    }
    this.trail.update(dt, this.v.R.cam.position);
    if (this.on) {
      const p = this.pos, w = this.width;
      if (this.B) { this.B.flare(p.x, p.y, p.z, w * 6, 0xc8d8ff, 1.4, 0.3); this.B.glow(p.x, p.y, p.z, w * 2, 0xffffff, 3); }
      else { this.v.glows.add(p.x, p.y, p.z, w * 5, 0xffc890, 5); this.v.glows.add(p.x, p.y, p.z, w * 1.6, 0xffffff, 8); }
    }
  }
}

// Tumbling wreckage.
export class Debris {
  constructor(v, list, shadow = false) {
    this.v = v; this.list = list; this.sw = {}; this.B = battle(v);
    const count = {}; for (const q of list) count[q.m] = (count[q.m] || 0) + 1;
    for (const m in count) this.sw[m] = new Swarm(v.root, v.K[m], count[m], shadow);
  }
  update(t, range = 2500, glow = false) {
    const cam = this.v.R.cam.position;
    for (const q of this.list) {
      if (q.dead) continue;
      const d = Math.abs(q.x - cam.x) + Math.abs(q.z - cam.z); if (d > range) continue;
      const b = this.v.K[q.m].box, size = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) / 2, a = t * 0.2 + q.seed, sw = this.sw[q.m];
      if (sw.H) sw.hull(q.x, q.y, q.z, a, a * 0.7, q.seed, q.r / size * 1.1, glow ? (this.heat ?? 0.5) * (0.4 + 0.8 * ((q.seed * 3.3) % 1)) : 0, q.seed, 1);
      else sw.add(q.x, q.y, q.z, a, a * 0.7, q.seed, q.r / size * 1.1);
      if (glow && d < 900 && !sw.H) this.v.glows.add(q.x, q.y, q.z, q.r * 2.2, 0xff6020, 0.5 + 0.2 * Math.sin(t * 4 + q.seed));
    }
    for (const m in this.sw) this.sw[m].done();
  }
}
