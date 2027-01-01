// Wanted level and the people who enforce it.
import { T } from './tuning.js';
import { makePerson, chase, BARKS } from './people.js';
import { makeVehicle, carDist } from './traffic.js';
import { EDGES, nearestEdge } from './roads.js';
import { clamp, damp, dampAngle } from './util.js';
import { BOUNDS } from './city.js';

// What each star level sends after you.
export const RESPONSE = [
  { foot: 0, cars: 0, kind: 'ranger' },
  { foot: 1, cars: 0, kind: 'ranger' },
  { foot: 2, cars: 1, kind: 'ranger' },
  { foot: 2, cars: 2, kind: 'cop' },
  { foot: 2, cars: 3, kind: 'cop', blocks: true },
  { foot: 3, cars: 4, kind: 'cop', blocks: true, heli: true },
];
export const OFFENCE = { sign: 45, bin: 15, ped: 60, taunt: 100, skitchCop: 120, car: 30, officer: 110, trespass: 100 };

export class Heat {
  constructor(game) {
    this.g = game; this.w = game.world; this.r = game.r;
    this.reset();
  }
  reset() {
    if (this.units) for (const u of this.units) this.drop(u);
    this.points = 0; this.stars = 0; this.units = []; this.blocks = [];
    this.seen = false; this.hidden = 0; this.bust = 0; this.spawnT = 0; this.blockT = 8; this.last = { x: 0, z: 0 };
    this.floor = 0; this.grace = 0; this.heli = null; this.lunges = 0; this.enabled = true; this.cap = T.maxStars; this.pressure = 1;
  }
  get evadeNeed() { return T.evadeSecBase + T.evadeSecPerStar * this.stars; }
  get evade() { return this.stars && !this.seen ? clamp(this.hidden / this.evadeNeed, 0, 1) : 0; }

  offend(kind, k = 1) {
    if (!this.enabled) return;
    this.points += (OFFENCE[kind] || 0) * k;
    this.sync();
    if (this.stars) { this.hidden = 0; this.last.x = this.g.player.x; this.last.z = this.g.player.z; }
  }
  set(stars) { this.points = stars * T.heatPerStar; this.sync(); this.hidden = 0; }
  sync() {
    const s = clamp(Math.floor(this.points / T.heatPerStar), this.floor, this.cap);
    this.points = clamp(this.points, this.floor * T.heatPerStar, this.cap * T.heatPerStar + 99);
    if (s !== this.stars) {
      const up = s > this.stars;
      if (up && !this.stars) { this.grace = 6; this.spawnT = 0.4; this.lunges = 0; this.last.x = this.g.player.x; this.last.z = this.g.player.z; }
      this.stars = s; this.g.emit('heat', { stars: s, up });
    }
  }
  clear(escaped) {
    const was = this.stars;
    this.points = 0; this.stars = 0; this.floor = 0; this.bust = 0; this.hidden = 0; this.seen = false;
    for (const u of this.units) { u.leaving = true; if (u.car) { u.car.goal = null; u.car.siren = false; } else { u.flee = true; u.state = u.state === 'down' ? 'down' : 'run'; } }
    this.clearBlocks();
    if (this.heli) this.heli.leaving = true;
    if (was) this.g.emit(escaped ? 'escaped' : 'heat', { stars: 0, was, up: false });
  }
  drop(u) { if (u.car) this.g.traffic.remove(u.car); u.gone = true; }
  clearBlocks() { for (const c of this.blocks) this.g.traffic.remove(c); this.blocks = []; }
  purge() { for (const u of this.units) this.drop(u); this.units = []; this.clearBlocks(); this.heli = null; }

  spawnFoot(kind, near) {
    const p = this.g.player;
    for (let i = 0; i < 24; i++) {
      let x, z;
      if (near) { x = near.x + this.r.range(-2.5, 2.5); z = near.z + this.r.range(-2.5, 2.5); }
      else {
        const a = p.yaw + Math.PI + this.r.range(-1.6, 1.6), d = this.r.range(22, 36);
        x = p.x + Math.sin(a) * d; z = p.z + Math.cos(a) * d;
      }
      if (x < BOUNDS.x0 + 2 || x > BOUNDS.x1 - 8 || z < BOUNDS.z0 + 2 || z > BOUNDS.z1 - 2) continue;
      const y = this.w.height(x, z);
      if (y - this.w.base(x, z) > 3 || this.w.blocked(x, y + 1, z, 0.5)) continue;
      if (!near && i < 16 && !this.w.clear(x, z, p.x, p.z, 1.2)) continue;
      const u = makePerson(x, z, { kind, state: 'run', y, yaw: Math.atan2(p.x - x, p.z - z), cool: 1.5 });
      this.units.push(u);
      this.g.crowd.say(u, BARKS[kind]);
      this.g.emit('whistle', { x, y, z });
      return u;
    }
    return null;
  }
  spawnCar(kind) {
    const p = this.g.player;
    let best = null, bs = -1e9;
    for (let i = 0; i < 20; i++) {
      const e = this.r.pick(EDGES), t = this.r.range(10, e.len - 10);
      const x = e.a.x + e.dx * t + e.lx * e.lane, z = e.a.z + e.dz * t + e.lz * e.lane, d = Math.hypot(x - p.x, z - p.z);
      if (d < 55 || d > 130) continue;
      const behind = -((x - p.x) * Math.sin(p.yaw) + (z - p.z) * Math.cos(p.yaw)) / d;
      const sc = behind * 30 - Math.abs(d - 80) * 0.3;
      if (sc > bs) { bs = sc; best = { x, z }; }
    }
    if (!best) return null;
    const car = makeVehicle(kind, best.x, best.z, Math.atan2(p.x - best.x, p.z - best.z), { ai: 'free', keep: true, siren: true, top: (kind === 'cop' ? T.copCarSpeed : T.rangerCarSpeed) * this.pressure, stopAt: 6, skitchName: kind === 'cop' ? 'Cop Skitch' : 'Ranger Skitch' });
    car.speed = 8; car.goal = { x: p.x, z: p.z };
    this.g.traffic.cars.push(car);
    const u = { car, kind, crew: false, get x() { return car.x; }, get z() { return car.z; }, get y() { return car.y; } };
    this.units.push(u);
    return u;
  }
  spawnBlock() {
    const p = this.g.player, sp = p.speed;
    if (sp < 5) return;
    const ax = p.x + p.vx / sp * 75, az = p.z + p.vz / sp * 75, n = nearestEdge(ax, az);
    if (n.d > 12 || n.t < 16 || n.t > n.e.len - 16 || Math.hypot(n.x - p.x, n.z - p.z) < 50) return;
    const yaw = Math.atan2(n.e.dx, n.e.dz);
    // two cars angled across the road with a gap to thread
    for (const s of [-1, 1]) {
      const c = makeVehicle('cop', n.x + n.e.lx * 3.6 * s, n.z + n.e.lz * 3.6 * s, yaw + s * 1.15, { ai: 'parked', keep: true, siren: true, block: true });
      this.g.traffic.cars.push(c); this.blocks.push(c);
    }
    this.g.emit('roadblock', { x: n.x, z: n.z });
  }

  update(dt) {
    const p = this.g.player;
    // leavers wander off
    for (const u of this.units) {
      if (!u.leaving) continue;
      u.leaveT = (u.leaveT || 0) + dt;
      if (!u.car) chase(u, p, dt, this.w, 2.5);
      if (u.leaveT > 12 || Math.hypot(u.x - p.x, u.z - p.z) > 70 || (u.leaveT > 4 && !this.g.inView(u.x, u.z))) this.drop(u);
    }
    this.units = this.units.filter(u => !u.gone);
    if (this.heli) this.flyHeli(dt);
    if (!this.stars) { this.points = Math.max(0, this.points - T.heatCoolPerSec * dt); this.bust = 0; return; }

    const R = RESPONSE[this.stars];
    const live = this.units.filter(u => !u.leaving);
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = 2.5;
      const cars = live.filter(u => u.car).length, foot = live.filter(u => !u.car && !u.fromCar).length;
      if (this.hidden < 3 || !live.length && this.floor) {
        if (cars < R.cars) this.spawnCar(R.kind);
        else if (foot < R.foot) this.spawnFoot(R.kind);
      }
    }
    if (R.heli && (!this.heli || this.heli.leaving)) this.heli = { x: p.x - 80, y: 45, z: p.z - 60, yaw: 0, a: 0, sx: p.x, sz: p.z };
    if (R.blocks) { this.blockT -= dt; if (this.blockT <= 0) { this.blockT = T.roadblockEverySec; this.clearBlocks(); this.spawnBlock(); } }

    // perception
    this.grace -= dt;
    this.lookT = (this.lookT || 0) - dt;
    if (this.lookT <= 0) {
      this.lookT = 0.25;
      let seen = false;
      for (const u of live) {
        const d = Math.hypot(u.x - p.x, u.z - p.z);
        u.sees = d < 12 || (d < T.sightM && this.w.clear(u.x, u.z, p.x, p.z, 1.4));
        if (u.sees) seen = true;
      }
      if (this.heli && !this.heli.leaving && Math.hypot(this.heli.sx - p.x, this.heli.sz - p.z) < 9) seen = true;
      if (seen) this.grace = 0; else if (this.grace > 0) seen = true; // dispatch knows where it started
      this.seen = seen;
    }
    if (this.seen) { this.hidden = 0; this.last.x = p.x; this.last.z = p.z; }
    else {
      this.hidden += dt;
      if (this.hidden > this.evadeNeed) {
        if (this.floor) { this.hidden = this.evadeNeed * 0.5; this.last.x = p.x; this.last.z = p.z; this.spawnT = 0; for (const u of live) if (Math.hypot(u.x - p.x, u.z - p.z) > 60) this.drop(u); }
        else { this.clear(true); return; }
      }
    }

    let pinning = false, tokens = live.filter(u => u.state === 'windup' || u.state === 'lunge').length;
    for (const u of live) {
      const d = Math.hypot(u.x - p.x, u.z - p.z);
      const tgt = u.sees || this.seen ? p : this.last;
      if (u.car) {
        const c = u.car;
        c.goal.x = tgt.x + (tgt === p ? p.vx * 0.5 : 0); c.goal.z = tgt.z + (tgt === p ? p.vz * 0.5 : 0);
        c.top = (u.kind === 'cop' ? T.copCarSpeed : T.rangerCarSpeed) * this.pressure * (d > 60 ? 1.25 : 1);
        const cd = carDist(c, p.x, p.z);
        if (cd < 1.6 && Math.abs(c.speed) < 5) pinning = true;
        // crew gets out when the car can't follow
        u.wait = Math.abs(c.speed) < 2.5 && d < 40 ? (u.wait || 0) + dt : 0;
        if (u.wait > 1.5 && !u.crew && live.filter(q => !q.car).length < R.foot + 1) { u.crew = true; const f = this.spawnFoot(u.kind, c); if (f) f.fromCar = u; }
        if (u.crew && d > 45) { u.crew = false; }
        if (d > 170) this.drop(u);
        continue;
      }
      u.cool -= dt;
      const top = (u.kind === 'cop' ? T.copFootSpeed : T.rangerSpeed) * this.pressure;
      u.hold = 1.1;
      if (u.state === 'windup') {
        if (u.t >= T.lungeWindupSec) { u.state = 'lunge'; u.t = 0; u.hitDone = false; this.lunges++; }
      } else if (u.state === 'lunge' && !u.hitDone && d < 1.2 && Math.abs(u.y - p.y) < 1.0) {
        u.hitDone = true;
        if (this.lunges > 1) this.g.tackle(u); // the first lunge of a chase always misses
        else this.g.emit('dodge', { x: u.x, y: u.y, z: u.z });
      } else if (u.state === 'run' && d < T.lungeRangeM && d > 1.6 && u.cool <= 0 && tokens < 1 && p.speed > 3 && p.mode === 'ride') {
        u.state = 'windup'; u.t = 0; u.cool = 3.5; tokens++;
        this.g.emit('windup', { x: u.x, y: u.y, z: u.z });
      }
      if (u.state === 'lunge' && u.t > 0.33 && !u.hitDone) { u.hitDone = true; if (d < 4) this.g.emit('dodge', { x: u.x, y: u.y, z: u.z }); }
      chase(u, tgt, dt, this.w, d > 40 ? top * 1.3 : top);
      if (u.state === 'run' && d < T.bustRangeM && Math.abs(u.y - p.y) < 1.5) pinning = true;
      if (u.state === 'run' && this.r() < dt * 0.12 && d < 25) this.g.crowd.say(u, BARKS[u.kind]);
      if (d > 110 || (u.stuck > 4 && !this.g.inView(u.x, u.z))) this.drop(u);
    }
    const slow = p.speed < T.bustMaxSpeed || p.mode === 'bail';
    if (pinning && slow && p.mode !== 'air') this.bust += dt / T.bustSec * (p.mode === 'bail' ? 0.6 : 1);
    else this.bust = Math.max(0, this.bust - dt * 0.8);
    if (this.bust >= 1) { this.bust = 0; this.g.busted(); }
  }

  flyHeli(dt) {
    const h = this.heli, p = this.g.player;
    h.a += dt * 0.25;
    const tx = h.leaving ? h.x + 100 : p.x + Math.cos(h.a) * 22, tz = h.leaving ? -400 : p.z + Math.sin(h.a) * 22;
    const dx = tx - h.x, dz = tz - h.z, d = Math.hypot(dx, dz), sp = Math.min(d, 20 * dt);
    if (d > 0.1) { h.x += dx / d * sp; h.z += dz / d * sp; }
    h.y = damp(h.y, p.y + 32, 1, dt);
    h.yaw = dampAngle(h.yaw, Math.atan2(p.x - h.x, p.z - h.z), 1.5, dt);
    // the spotlight lags, so sharp turns slip out of it
    const sx = p.x - h.sx, sz = p.z - h.sz, sd = Math.hypot(sx, sz), ss = Math.min(sd, 11.5 * dt);
    if (sd > 0.01) { h.sx += sx / sd * ss; h.sz += sz / sd * ss; }
    if (h.leaving && (h.leaveT = (h.leaveT || 0) + dt) > 8) this.heli = null;
  }
}
