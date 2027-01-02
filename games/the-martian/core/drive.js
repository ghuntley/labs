// Rover driving along a chain of waypoints.
import { T } from './tuning.js';
import { Sim } from './sim.js';
import { clamp, damp, wrapAngle, approach, lerp } from './util.js';
import { pushOut } from './world.js';

export class Drive extends Sim {
  constructor(beat, scene, o = {}) {
    super(beat, o);
    this.S = scene; this.route = scene.route; this.i = 0;
    const s = this.route.start;
    this.v = { x: s.x, y: scene.ground(s.x, s.z), z: s.z, yaw: s.yaw, speed: 0, steer: 0, pitch: 0, roll: 0, vy: 0, spin: 0, air: false, boost: 0 };
    this.trailer = beat.tow ? { x: s.x - Math.sin(s.yaw) * T.towLenM, z: s.z - Math.cos(s.yaw) * T.towLenM, yaw: s.yaw, y: 0, pitch: 0, roll: 0, spin: 0 } : null;
    let L = 0, prev = s; this.legs = [];
    for (const p of this.route.pts) { const d = Math.hypot(p.x - prev.x, p.z - prev.z); this.legs.push(d); L += d; prev = p; }
    this.length = L; this.odo = 0;
    this.swapAt = beat.swap ? Math.max(0, Math.floor(this.route.pts.length / 2) - 1) : -1;
    const firstLeg = beat.swap ? this.legs.slice(0, this.swapAt + 1).reduce((a, b) => a + b, 0) : L;
    const rest = L - firstLeg;
    this.cap = [firstLeg, rest].map((d) => Math.max(50, d) * T.batteryReserve * this.D.fuel);
    this.cell = 0; this.battery = 1; this.swapping = false; this.swapT = 0;
    this.warmth = 1; this.stuck = 0; this.hitT = 0; this.clean = true;
    this.top = beat.crawl ? T.crawlMps * 1.3 : T.roverMps;
    this.settle(1);
    if (this.trailer) this.settleTrailer(1);
  }
  get gate() { return this.route.pts[Math.min(this.i, this.route.pts.length - 1)]; }
  get dist() { const g = this.gate; return Math.hypot(g.x - this.v.x, g.z - this.v.z); }
  get bearing() { const g = this.gate; return wrapAngle(Math.atan2(g.x - this.v.x, g.z - this.v.z) - this.v.yaw); }
  get km() { return (this.beat.km || 0) * this.progress; }
  get prompt() { return this.swapping && !this.over ? 'Swap battery leads' : ''; }
  aid() { this.battery = Math.min(1, this.battery + T.aidBattery); this.warmth = Math.min(1, this.warmth + 0.3); }

  tilt(o, k) {
    const G = this.S.ground, s = Math.sin(o.yaw), c = Math.cos(o.yaw);
    const f = G(o.x + s * 1.8, o.z + c * 1.8), b = G(o.x - s * 1.8, o.z - c * 1.8), l = G(o.x + c * 1.4, o.z - s * 1.4), r = G(o.x - c * 1.4, o.z + s * 1.4);
    o.pitch = lerp(o.pitch, -Math.atan2(f - b, 3.6), k); o.roll = lerp(o.roll, Math.atan2(l - r, 2.8), k);
    return (f + b + l + r) / 4;
  }
  settle(k) { this.v.y = this.tilt(this.v, k); }
  settleTrailer(k) {
    const t = this.trailer, v = this.v, hx = v.x - Math.sin(v.yaw) * 3, hz = v.z - Math.cos(v.yaw) * 3, L = T.towLenM - 3;
    let a = Math.atan2(hx - t.x, hz - t.z);
    a = v.yaw + clamp(wrapAngle(a - v.yaw), -1.1, 1.1);
    t.yaw = a; t.x = hx - Math.sin(a) * L; t.z = hz - Math.cos(a) * L; t.y = this.tilt(t, k);
  }

  step(dt, I) {
    const v = this.v;
    if (this.over) { v.speed = approach(v.speed, 0, 10 * dt); this.advance(dt); return; }
    this.t += dt; this.hitT -= dt;
    let thr = clamp(I.my, -1, 1), steer = clamp(-I.mx, -1, 1); // +steer turns left (increasing yaw)
    if (this.swapping) {
      thr = 0; steer = 0; v.speed = approach(v.speed, 0, 12 * dt);
      if (I.act || (this.o.toggle && (this.latch ||= I.actP))) {
        this.swapT += dt / (this.quick ? 0.1 : T.swapS);
        if (this.swapT >= 1) { this.swapping = false; this.latch = false; this.cell = 1; this.battery = 1; this.emit('swapped'); }
      } else this.swapT = Math.max(0, this.swapT - dt);
    }
    const boosting = (I.run || I.alt) && thr > 0 && !this.beat.crawl;
    v.boost = lerp(v.boost, boosting ? 1 : 0, damp(4, dt));
    let top = (boosting ? T.roverBoostMps : this.top) * (this.trailer ? 0.92 : 1) * (this.quick ? 3 : 1);
    if (this.beat.cold) top *= 0.7 + 0.3 * this.warmth;
    const acc = T.roverAccel * (boosting ? 1.4 : 1) * (this.quick ? 4 : 1);
    if (thr > 0.05) v.speed = v.speed < -0.1 ? approach(v.speed, 0, T.roverBrake * dt) : v.speed > top ? approach(v.speed, top, 4 * dt) : approach(v.speed, top * thr, acc * dt);
    else if (thr < -0.05) v.speed = v.speed > 0.1 ? approach(v.speed, 0, T.roverBrake * -thr * dt) : approach(v.speed, T.roverReverseMps * thr, acc * dt);
    else v.speed = approach(v.speed, 0, T.roverDrag * dt);
    // slopes pull
    if (!v.air) v.speed += Math.sin(v.pitch) * T.gravity * T.slopeDrag * dt * (Math.abs(thr) > 0.05 || Math.abs(v.speed) > 0.5 ? 1 : 0);
    v.steer = lerp(v.steer, steer, damp(steer ? 7 : 9, dt));
    const sp = Math.abs(v.speed);
    const grip = clamp(sp / 4, 0, 1) * lerp(1.15, 0.75, clamp(sp / T.roverBoostMps, 0, 1));
    v.yaw += v.steer * T.roverTurnRad * grip * Math.sign(v.speed) * dt * (this.quick ? 2 : 1);
    this.advance(dt);

    // battery and cold
    const used = (sp * dt) / this.cap[this.cell];
    if (!this.quick) this.battery -= used * (boosting ? 1.25 : 1);
    if (this.swapping) this.battery = Math.max(this.battery, 0.02);
    if (this.beat.cold && !this.quick) this.warmth -= (dt * (this.length / 11) ** -1 * 0.7) / this.D.fuel;
    if (this.battery <= 0) { this.battery = 0; this.lose('The battery is flat, far from the next waypoint.'); return; }
    if (this.warmth <= 0) { this.warmth = 0; this.lose('The cold won before you made it back.'); return; }
    if (this.battery < 0.2 && !this.warned) { this.warned = true; this.emit('lowBattery'); }

    // recovery when wedged
    if (Math.abs(thr) > 0.3 && sp < 0.8) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt);
    if (this.stuck > T.stuckS || (I.actP && this.t > 1 && !this.swapping && sp < 1 && this.hitT > -3)) this.recover();

    // gates
    const d = this.dist;
    const done = this.legs.slice(0, this.i).reduce((a, b) => a + b, 0);
    this.progress = Math.max(this.progress, clamp((done + Math.max(0, this.legs[this.i] - d)) / this.length, 0, 0.999));
    if (d < T.gateM) {
      const it = this.beat.items[this.i];
      this.emit('gate', { i: this.i, item: it });
      if (this.clean) this.bonus += 5;
      this.clean = true;
      if (this.i === this.swapAt) { this.swapping = true; this.swapT = 0; this.warned = false; this.emit('needSwap'); }
      this.i++;
      if (this.i >= this.route.pts.length) { if (this.beat.crash) this.emit('crash'); this.win(); }
    }
  }
  recover() {
    const v = this.v, g = this.gate; this.stuck = 0;
    const from = this.i ? this.route.pts[this.i - 1] : this.route.start;
    const yaw = Math.atan2(g.x - from.x, g.z - from.z);
    // step back onto the line between gates
    const L = Math.hypot(g.x - from.x, g.z - from.z), along = clamp(((v.x - from.x) * (g.x - from.x) + (v.z - from.z) * (g.z - from.z)) / L, 0, L - 20);
    v.x = from.x + Math.sin(yaw) * along; v.z = from.z + Math.cos(yaw) * along; v.yaw = yaw; v.speed = 0; v.air = false; v.vy = 0;
    pushOut(v, 3, this.S.shapes); this.settle(1);
    if (this.trailer) { this.trailer.x = v.x - Math.sin(yaw) * 7; this.trailer.z = v.z - Math.cos(yaw) * 7; this.settleTrailer(1); }
    this.emit('recover');
  }
  advance(dt) {
    const v = this.v, s = Math.sin(v.yaw), c = Math.cos(v.yaw), d = v.speed * dt;
    v.x += s * d; v.z += c * d; v.spin += d / 0.62; this.odo += Math.abs(d);
    // two probes along the hull
    for (const off of [1.3, -1.3]) {
      const q = { x: v.x + s * off, z: v.z + c * off }, hit = pushOut(q, T.roverRadiusM * 0.85, this.S.shapes);
      if (!hit) continue;
      v.x = q.x - s * off; v.z = q.z - c * off;
      const into = -(s * hit.nx + c * hit.nz) * Math.sign(v.speed || 1);
      if (into > 0) {
        const impact = Math.abs(v.speed) * into;
        if (impact > 4 && this.hitT <= 0 && !this.over) {
          this.hitT = 1; this.misses++; this.clean = false; this.battery -= T.crashCost; this.emit('bump', { v: impact, x: q.x, z: q.z });
        }
        v.speed *= 1 - clamp(into * T.crashLossMps, 0.05, 0.9) * (impact > 4 ? 1 : 0.1);
        // glance off
        const side = s * hit.nz - c * hit.nx;
        if (v.speed > 0) v.yaw += (side > 0 ? -1 : 1) * 1.5 * dt * (1 - into * 0.5);
      }
    }
    const B = this.S.bound, bx = v.x - B.x, bz = v.z - B.z, bd = Math.hypot(bx, bz);
    if (bd > B.r) { v.x = B.x + (bx / bd) * B.r; v.z = B.z + (bz / bd) * B.r; v.speed *= 0.9; }
    const gy = this.tilt(v, damp(10, dt));
    // a little air over crests
    const ny = v.y + v.vy * dt - 0.5 * T.gravity * 2.5 * dt * dt;
    if (ny > gy + 0.05 && (v.air || Math.abs(v.speed) > 8)) { v.air = true; v.vy -= T.gravity * 2.5 * dt; v.y = ny; }
    else {
      if (v.air && v.vy < -3) this.emit('thump', { v: -v.vy });
      v.vy = clamp((gy - v.y) / dt, -8, 6); v.y = gy; v.air = false;
    }
    if (this.trailer) { this.settleTrailer(damp(10, dt)); this.trailer.spin += d / 0.62; }
  }
}
