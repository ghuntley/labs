// Heat, pursuit and the long arm of the traffic branch.
import { T } from './tuning.js';
import { clamp, dist, damp, dampAngle } from './util.js';
import { city, canSee, nearestEdge } from './city.js';
import { makeVehicle } from './physics.js';
import { VID } from './vehicles.js';
import { makePilot, pilot } from './pilot.js';
import { makeFoe } from './folk.js';

export const starFor = (heat) => { let s = 0; for (let i = 1; i <= 5; i++) if (heat >= T.heatPerStar[i]) s = i; return s; };

const SQUADS = [[], ['copbike'], ['copbike', 'jeep'], ['jeep', 'copbike', 'jeep'], ['jeep', 'suv', 'copbike', 'jeep', 'jeep'], ['suv', 'jeep', 'bus', 'suv', 'copbike', 'jeep']];

export class Police {
  constructor(g) {
    this.g = g; this.heat = 0; this.stars = 0; this.cap = 0; this.slack = 0; this.units = []; this.seen = false; this.evade = 0; this.bust = 0;
    this.spawnT = 0; this.last = { x: 0, z: 0 }; this.heli = null; this.blockT = 8; this.floor = 0; this.grace = 0; this.peak = 0;
  }
  get evadeLeft() { return this.stars ? clamp(this.evade / T.evadeSec[this.stars], 0, 1) : 0; }

  add(n, why) {
    if (this.g.noHeat || n <= 0) return;
    const before = this.stars;
    this.heat = Math.min(this.cap ? T.heatPerStar[this.cap + 1] - 1 || T.heatMax : T.heatMax, this.heat + n);
    this.update(before, why);
    if (this.stars) { this.evade = 0; this.last.x = this.g.player.x; this.last.z = this.g.player.z; }
  }
  set(stars, why) {
    const before = this.stars;
    this.heat = stars ? Math.max(this.heat, T.heatPerStar[stars]) : 0;
    if (!stars) return this.clear();
    this.update(before, why);
    this.evade = 0; this.last.x = this.g.player.x; this.last.z = this.g.player.z;
  }
  update(before, why) {
    this.stars = starFor(this.heat);
    if (this.stars > before) {
      this.peak = Math.max(this.peak, this.stars);
      if (!before) { this.spawnT = 0.5; this.seen = true; this.grace = 8; this.hold = 0; }
      this.g.emit('heat', { stars: this.stars, up: true, why });
    }
  }
  lower(n) {
    const s = Math.max(this.floor, this.stars - n);
    if (s <= 0) return this.clear(true);
    this.heat = T.heatPerStar[s]; this.stars = s;
    this.g.emit('heat', { stars: s, up: false });
  }
  clear(escaped = false) {
    const had = this.stars;
    this.heat = 0; this.stars = 0; this.cap = 0; this.slack = 0; this.evade = 0; this.bust = 0; this.seen = false; this.floor = 0;
    for (const u of this.units) this.dismiss(u);
    this.units = [];
    for (const f of this.g.foes) if (f.type === 'cop' && f.hp > 0 && f.state !== 'tumble') { f.state = 'leave'; f.t = 0; }
    if (this.heli) this.heli.leaving = true;
    this.g.clearBarriers();
    if (had && escaped) this.g.emit('escaped', { stars: Math.max(had, this.peak) });
    this.peak = 0;
  }
  dismiss(u) {
    u.keep = false; u.siren = false; u.ai = null;
    if (u.driver === 'cop') {
      if (!u.wrecked && this.g.traffic.recover(u)) return;
      u.mode = 'loose'; u.driver = null; u.looseT = 0;
    }
  }

  spawnPoint(minR, maxR, ahead = 0) {
    const g = this.g, p = g.player, R = g.R;
    const hx = Math.sin(p.a), hz = Math.cos(p.a);
    let best = null, bs = -Infinity;
    const pool = city.edges.filter((e) => Math.hypot(e.mx - p.x, e.mz - p.z) < maxR + e.len / 2);
    if (!pool.length) return null;
    for (let i = 0; i < 16; i++) {
      const e = R.pick(pool), s = R.range(e.t0 + 5, e.len - e.t1 - 5);
      const x = e.a.x + e.dx * s + e.dz * 2, z = e.a.z + e.dz * s - e.dx * 2;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < minR || d > maxR) continue;
      let score = R() + (((x - p.x) * hx + (z - p.z) * hz) / d) * ahead;
      if (g.inView(x, z) && canSee(p, { x, z })) score -= 2;
      if (score > bs) { bs = score; best = { x, z, e }; }
    }
    return best;
  }

  spawnUnit(key) {
    const at = this.spawnPoint(T.copSpawnMinM, T.copSpawnMaxM + 30, 0.3);
    if (!at) return;
    const p = this.g.player;
    const c = makeVehicle(VID[key], at.x, at.z, Math.atan2(p.x - at.x, p.z - at.z), 1);
    if (key === 'suv') { c.color = 0xf4f4f4; c.livery = true; }
    if (key === 'bus') { c.color = 0x23408e; c.livery = true; }
    c.mode = 'ai'; c.driver = 'cop'; c.cop = true; c.siren = true; c.keep = true;
    c.ai = makePilot({ aggr: 0.9, direct: 35 });
    c.power = 0.82 + this.stars * 0.05;
    this.g.traffic.add(c); this.units.push(c);
  }

  roadblock() {
    const g = this.g, p = g.player;
    if (!p.car || Math.abs(p.car.v) < 10) return;
    const fx = Math.sin(p.car.a), fz = Math.cos(p.car.a);
    const n = nearestEdge(p.x + fx * 110, p.z + fz * 110);
    if (n.d > 10 || n.s < 25 || n.s > n.e.len - 25) return;
    const e = n.e;
    if (Math.abs(e.dx * fx + e.dz * fz) < 0.8) return;
    // leave a gap a sharp driver can thread
    const gapAt = g.R.range(-e.w + 3, e.w - 3), a = Math.atan2(e.dx, e.dz);
    for (let l = -e.w + 1.5; l <= e.w - 1.4; l += 3.1) {
      if (Math.abs(l - gapAt) < 2.6) continue;
      g.addBarrier(n.x + e.dz * l, n.z - e.dx * l, a);
    }
    g.emit('roadblock', { x: n.x, z: n.z });
  }

  step(dt) {
    const g = this.g, p = g.player;
    if (this.heli) this.stepHeli(dt);
    if (!this.stars) { this.heat = Math.max(0, this.heat - dt * 0.5); return; }

    // squad upkeep
    this.units = this.units.filter((u) => {
      const d = dist(u, p);
      if (u.wrecked || u.driver !== 'cop' || d > 260 || u.dead) {
        if (u.driver === 'cop') { u.keep = false; u.ai = null; u.siren = false; if (d > 260) u.dead = true; else { u.mode = 'loose'; u.driver = null; } }
        return false;
      }
      return true;
    });
    const squad = SQUADS[this.stars];
    const want = Math.min(squad.length, T.copUnits[this.stars]);
    this.spawnT -= dt;
    if (this.units.length < want && this.spawnT <= 0 && (this.seen || this.evade < 3)) {
      this.spawnUnit(squad[this.units.length]); this.spawnT = this.stars >= 3 ? 1.2 : 2;
    }
    if (this.stars >= 4 && !this.heli) { this.heli = { x: p.x + 150, y: 60, z: p.z - 150, a: 0, vx: 0, vz: 0, leaving: false, t: 0 }; g.emit('heli', {}); }
    if (this.heli && this.stars >= 4) this.heli.leaving = false;
    if (this.stars >= 3) { this.blockT -= dt; if (this.blockT <= 0) { this.blockT = 16 - this.stars * 1.5; this.roadblock(); } }

    // perception
    this.look = (this.look || 0) - dt;
    if (this.look <= 0) {
      this.look = 0.25;
      let seen = false;
      const range = T.sightM * (g.hidden ? 0.45 : 1) * (1 - (this.slack || 0));
      for (const u of this.units) { u.sees = dist(u, p) < range && canSee(u, p); seen ||= u.sees; }
      for (const f of g.foes) if (f.type === 'cop' && f.hp > 0 && dist(f, p) < 45 && canSee(f, p)) seen = true;
      if (this.heli && !this.heli.leaving && dist(this.heli, p) < 55 && !g.hidden) seen = true;
      this.seen = seen;
    }
    this.grace -= dt; this.hold = (this.hold || 0) - dt;
    if (this.hold > 0) { this.evade = 0; this.last.x = p.x; this.last.z = p.z; this.seen = true; }
    else if (this.seen || this.grace > 0) { this.evade = Math.max(0, this.evade - dt * 2); this.last.x = p.x; this.last.z = p.z; }
    else if (!this.floor || this.stars > this.floor) {
      this.evade += dt * (g.hidden ? 1.8 : 1);
      if (this.evade >= T.evadeSec[this.stars]) {
        if (this.floor) { this.heat = T.heatPerStar[this.floor]; this.stars = this.floor; this.evade = 0; }
        else { this.clear(true); return; }
      }
    }

    // pursuit
    let close = false;
    const psp = p.car ? Math.hypot(p.car.vx, p.car.vz) : Math.hypot(p.vx, p.vz);
    this.units.forEach((u, i) => {
      const d = dist(u, p);
      let tx = this.last.x, tz = this.last.z;
      const opts = { ram: this.stars >= 2, ignore: p.car };
      if (this.seen && p.car) {
        const lead = clamp(d / 30, 0, 1.2);
        tx += p.car.vx * lead; tz += p.car.vz * lead;
        // flank instead of queueing up behind
        if (d < 30 && i % 3 !== 0 && this.stars >= 2) { const s = i % 2 ? 3 : -3; tx += Math.cos(p.car.a) * s; tz -= Math.sin(p.car.a) * s; }
      }
      // a stopped suspect gets boxed in, not shunted down the road
      u.idleT = p.car && Math.abs(g.inp?.gas || 0) < 0.1 && !g.inp?.boost ? (u.idleT || 0) + dt : 0;
      const parked = p.car && (psp < 4 || u.idleT > 0.8);
      if (parked && this.seen && d < 30) { tx = p.x; tz = p.z; opts.ram = false; opts.stop = 3.5 + u.hl + p.car.hl; }
      if (!p.car || this.stars === 1) { opts.stop = p.car ? 7 : 9; opts.ram = false; if (this.stars === 1 && p.car && psp > 6) { opts.stop = 0; opts.speed = psp + (d > 14 ? 6 : 0.5); } }
      if (!this.seen) { // search around the last sighting
        const w = u.wander || this.last;
        if (Math.hypot(u.x - w.x, u.z - w.z) < 14) u.wander = this.spawnPoint(30, 110) || { x: p.x, z: p.z };
      }
      if (!this.seen && u.wander) { tx = u.wander.x; tz = u.wander.z; } else if (this.seen) u.wander = null;
      // a touch of catch-up so chases stay chases
      u.power = (0.84 + this.stars * 0.045) * (d > 60 ? 1.3 : 1) * (p.car ? clamp(p.car.spec.top / u.spec.top, 0.75, 1.2) * 1.08 : 1) * (1 - (this.slack || 0) * 0.5);
      u.input = pilot(g, u, u.ai, tx, tz, dt, opts);
      if (d < T.bustRangeM + u.hl + (p.car ? p.car.hl * 0.5 : 0)) close = true;
      // officers get out when the suspect is on foot or stopped
      if ((!p.car && d < 16) || (p.car && d < 10 && psp < 1 && this.bust > 0.3)) {
        u.footT = (u.footT || 0) + dt;
        const out = g.foes.filter((f) => f.type === 'cop' && f.hp > 0).length;
        if (!u.deployed && out < 2 + this.stars && Math.abs(u.v) < 4) {
          u.deployed = true;
          const f = makeFoe('cop', u.x + Math.cos(u.a) * (u.hw + 0.6), u.z - Math.sin(u.a) * (u.hw + 0.6));
          g.foes.push(f); g.emit('whistle', { x: f.x, z: f.z });
        }
      }
      if (d > 40) u.deployed = false;
    });
    for (const f of g.foes) {
      if (f.type !== 'cop' || f.hp <= 0) continue;
      const d = dist(f, p);
      if (d < (p.car ? 3.5 + p.car.hw : 2.2) && f.state !== 'tumble') close = true;
      if (d > 90) f.gone = true;
    }
    if (close && (psp < T.bustMaxMps || (p.car && psp < 8 && Math.abs(g.inp?.gas || 0) < 0.1 && !g.inp?.boost)) && !p.down) this.bust += dt / (T.bustSec * (p.car ? 1.3 : 1));
    else this.bust = Math.max(0, this.bust - dt * 0.5);
    if (this.bust >= 1) { this.bust = 0; g.busted(); }
  }

  stepHeli(dt) {
    const h = this.heli, p = this.g.player;
    h.t += dt;
    let tx = p.x + Math.cos(h.t * 0.4) * 22, tz = p.z + Math.sin(h.t * 0.4) * 22;
    if (h.leaving) { tx = h.x + 300; tz = h.z + 300; if (dist(h, p) > 320) { this.heli = null; return; } }
    else if (!this.seen && this.evade > 2) { tx = this.last.x + Math.cos(h.t * 0.5) * 40; tz = this.last.z + Math.sin(h.t * 0.5) * 40; }
    const dx = tx - h.x, dz = tz - h.z, d = Math.hypot(dx, dz) || 1, sp = Math.min(30, d * 0.8);
    h.vx = damp(h.vx, (dx / d) * sp, 1.2, dt); h.vz = damp(h.vz, (dz / d) * sp, 1.2, dt);
    h.x += h.vx * dt; h.z += h.vz * dt; h.y = damp(h.y, h.leaving ? 80 : 34, 0.8, dt);
    h.a = dampAngle(h.a, Math.atan2(p.x - h.x, p.z - h.z), 2, dt);
  }
}
