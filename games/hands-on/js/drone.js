import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { T } from './tuning.js';
import { L, TABLE_Y, SEAT_R } from './layout.js';
import { clamp, damp, rng } from './motion.js';

// Flight happens in seat space; the arena is centred over the table.
export const ARENA = new THREE.Vector3(0, TABLE_Y, -SEAT_R);
const _d = new THREE.Vector3(), _w = new THREE.Vector3();

export class Drone {
  constructor(seed = 1, lane = 0) {
    this.rand = rng(seed * 7919 + 13);
    this.lane = lane;
    this.home = new THREE.Vector3(L.dock.x, TABLE_Y + 0.022, L.dock.z);
    this.pos = this.home.clone(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.tiltX = 0; this.tiltZ = 0; this.spin = 0; this.power = 0;
    this.state = 'docked'; // docked | flying | landing
    this.flip = 0; this.beam = new THREE.Vector3(); this.beamOn = 0;
    this.ring = { pos: new THREE.Vector3(), n: 0, age: 0, normal: new THREE.Vector3(0, 0, 1) };
    this.sparks = [0, 1, 2].map(() => ({ pos: new THREE.Vector3(), alive: false, wait: 0, pulled: 0, seed: this.rand() * 10 }));
    this.remote = null; this.trickKind = 0; this.pulseCool = 0; this.pulseT = 0; this.boost = 0;
    this.time = 0;
    this.events = [];
    this.placeRing(true);
  }
  arenaPoint(out, minH = 0.16, maxH = 0.5, rMax = T.droneArenaM * 0.8) {
    // keep each seat's targets mostly on its own side so drones don't stack
    const a = (this.rand() - 0.5) * 4.4, r = 0.12 + this.rand() * (rMax - 0.12);
    return out.set(ARENA.x + Math.sin(a) * r, TABLE_Y + minH + this.rand() * (maxH - minH), ARENA.z + Math.cos(a) * r);
  }
  placeRing(first) {
    const prev = this.ring.pos.clone();
    if (first) this.ring.pos.set(0.14 * (this.rand() > 0.5 ? 1 : -1), TABLE_Y + 0.24, ARENA.z + 0.02);
    else for (let i = 0; i < 12; i++) {
      // alternate low and high so the triggers matter
      const high = this.ring.n % 2 === 1;
      this.arenaPoint(this.ring.pos, high ? 0.3 : 0.14, high ? 0.42 : 0.24);
      if (this.ring.pos.distanceTo(prev) > T.ringGapM) break;
    }
    const from = first ? this.home : prev;
    this.ring.normal.subVectors(this.ring.pos, from); this.ring.normal.y *= 0.3; this.ring.normal.normalize();
    this.ring.age = 0;
  }
  spawnSpark(s) {
    // appear away from the drone and from the other sparks, so each one is a short trip
    const from = this.pos.distanceTo(this.home) < 0.05 ? _w.set(0, TABLE_Y + T.droneHoverM, ARENA.z + 0.26) : this.pos;
    let best = -1;
    for (let i = 0; i < 10; i++) {
      this.arenaPoint(_d, 0.14, 0.44, T.droneArenaM * 0.9);
      let gap = _d.distanceTo(from);
      for (const o of this.sparks) if (o !== s && o.alive) gap = Math.min(gap, _d.distanceTo(o.pos) * 1.4);
      if (gap > best) { best = gap; s.pos.copy(_d); }
      if (gap > T.sparkGapM) break;
    }
    s.alive = true; s.pulled = 0;
  }
  get active() { return this.state !== 'docked'; }

  launch() { if (this.state !== 'flying') { this.state = 'flying'; this.lift = T.droneTakeoffSec; this.events.push('takeoff'); for (const s of this.sparks) if (!s.alive) this.spawnSpark(s); } }
  land() { if (this.state === 'flying') this.state = 'landing'; }
  doFlip(kind = 2) { if (this.state === 'flying' && this.flip <= 0) { this.flip = 1e-4; this.trickKind = kind; this.events.push('flip'); return true; } return false; }
  /** Face buttons: 0 spin, 1 magnet pulse, 2 flip, 3 barrel roll. */
  trick(id) {
    if (this.state !== 'flying') return false;
    if (id !== 1) return this.doFlip(id);
    if (this.pulseCool > 0) { this.events.push('cooldown'); return false; }
    this.pulseCool = T.pulseCoolSec; this.pulseT = 1e-4; this.events.push('pulse');
    if (!this.remote) for (const s of this.sparks) if (s.alive && !s.pulled && s.pos.distanceTo(this.pos) < T.pulseRangeM) s.pulled = 1;
    return true;
  }

  update(dt, inp) {
    this.time += dt;
    this.ring.age += dt;
    this.pulseCool = Math.max(0, this.pulseCool - dt);
    if (this.pulseT > 0) { this.pulseT += dt / 0.6; if (this.pulseT >= 1) this.pulseT = 0; }
    const want = _w.set(0, 0, 0);
    if (this.remote) {
      _d.subVectors(this.remote.pos, this.pos).multiplyScalar(T.peerLerpRate);
      this.pos.lerp(this.remote.pos, 1 - Math.exp(-T.peerLerpRate * dt));
      this.vel.lerp(_d.clampLength(0, 1), 1 - Math.exp(-8 * dt));
    } else if (this.state === 'flying') {
      const sp = T.droneSpeedMps * (this.boost > 0 ? T.glowBoost : 1);
      want.set(inp.lx * sp, (inp.rt - inp.lt) * T.droneClimbMps, -inp.ly * sp);
      // glide up off the dock and out over the table until the pilot takes over
      const h = this.pos.y - TABLE_Y, manual = Math.abs(inp.lx) + Math.abs(inp.ly) + inp.lt + inp.rt > 0.3;
      if (this.lift > 0) {
        this.lift -= dt;
        if (manual && h > T.droneMinM) this.lift = 0;
        else want.set((0 - this.pos.x) * 2, (T.droneHoverM - h) * 3, (ARENA.z + 0.26 - this.pos.z) * 2).clampLength(0, 0.4);
      } else if (h < T.droneMinM + 0.02 && inp.lt < 0.1) want.y = Math.max(want.y, 0.2);
      this.vel.lerp(want, 1 - Math.exp(-(want.lengthSq() > this.vel.lengthSq() ? T.droneAccel : T.droneBrake) * dt));
      this.pos.addScaledVector(this.vel, dt);
      this.confine();
    } else if (this.state === 'landing') {
      _d.subVectors(this.home, this.pos);
      const flat = Math.hypot(_d.x, _d.z);
      const cruise = flat > 0.03 ? Math.max(this.home.y + 0.12, Math.min(this.pos.y, this.home.y + 0.2)) : this.home.y;
      want.set(_d.x * 3, (cruise - this.pos.y) * 4, _d.z * 3).clampLength(0, 0.6);
      this.vel.lerp(want, 1 - Math.exp(-6 * dt));
      this.pos.addScaledVector(this.vel, dt);
      if (_d.length() < 0.006) { this.pos.copy(this.home); this.vel.set(0, 0, 0); this.state = 'docked'; this.events.push('landed'); }
    }
    this.power = damp(this.power, this.state === 'docked' ? 0 : 1, this.state === 'docked' ? 3 : 6, dt);
    this.spin += dt * this.power * 90;
    // attitude
    const sp = Math.hypot(this.vel.x, this.vel.z);
    let yawGoal = this.yaw;
    if (this.state === 'flying' && this.beamOn > 0.2) yawGoal = Math.atan2(-this.beam.x, -this.beam.z);
    else if (sp > 0.12) yawGoal = Math.atan2(-this.vel.x, -this.vel.z);
    else if (this.state !== 'flying') yawGoal = 0;
    let dy = Math.atan2(Math.sin(yawGoal - this.yaw), Math.cos(yawGoal - this.yaw));
    this.yaw += dy * (1 - Math.exp(-6 * dt));
    this.tiltX = damp(this.tiltX, clamp(this.vel.z / T.droneSpeedMps, -1, 1) * T.droneTiltRad, 8, dt);
    this.tiltZ = damp(this.tiltZ, clamp(-this.vel.x / T.droneSpeedMps, -1, 1) * T.droneTiltRad, 8, dt);
    if (this.flip > 0) { this.flip += dt / T.flipSec; if (this.flip >= 1) this.flip = 0; }

    // beam from the right stick: x across, y up/down, always reaching away from the pilot a little
    const mag = this.state === 'flying' ? Math.min(1, Math.hypot(inp.rx, inp.ry)) : 0;
    this.beamOn = damp(this.beamOn, mag > 0.3 ? 1 : 0, 14, dt);
    if (mag > 0.3) this.beam.set(inp.rx, inp.ry, -0.35).normalize();

    if (this.remote || this.state !== 'flying') { if (this.state !== 'flying') for (const s of this.sparks) s.alive = false; return; }

    // ring
    if (this.ring.age > 0.3 && this.pos.distanceTo(this.ring.pos) < T.ringRadiusM + T.ringGraceM) {
      this.ring.n++; this.events.push('ring'); this.lastRing = this.ring.pos.clone(); this.placeRing(false);
    }
    // sparks
    for (const s of this.sparks) {
      if (!s.alive) { s.wait -= dt; if (s.wait <= 0) this.spawnSpark(s); continue; }
      _d.subVectors(s.pos, this.pos); const dist = _d.length();
      if (mag > 0.3 && dist < T.beamRangeM * (this.boost > 0 ? 1.5 : 1)) {
        // compare in the stick plane
        const sx = _d.x, sy = _d.y, sl = Math.hypot(sx, sy) || 1;
        const c = (sx * inp.rx + sy * inp.ry) / (sl * Math.hypot(inp.rx, inp.ry));
        if (c > Math.cos(T.beamConeRad) || sl < 0.04) s.pulled = 1;
      }
      if (s.pulled) { s.pulled += dt; s.pos.addScaledVector(_d, -Math.min(1, (T.beamPullMps * (0.5 + s.pulled * 2) * dt) / (dist || 1))); }
      if (dist < 0.045) { s.alive = false; s.wait = T.sparkRespawnSec + this.rand(); this.events.push('spark'); this.lastSpark = s.pos.clone(); }
    }
  }
  confine() {
    const p = this.pos;
    // allowed: the arena disc plus a corridor back to the dock
    let dx = p.x - ARENA.x, dz = p.z - ARENA.z; const r = Math.hypot(dx, dz);
    const inCorridor = Math.abs(p.x - this.home.x) < 0.12 && p.z > ARENA.z && p.z < this.home.z + 0.02;
    if (r > T.droneArenaM && !inCorridor) {
      // nearest allowed point
      const ax = ARENA.x + (dx / r) * T.droneArenaM, az = ARENA.z + (dz / r) * T.droneArenaM;
      const cx = clamp(p.x, this.home.x - 0.12, this.home.x + 0.12), cz = clamp(p.z, ARENA.z, this.home.z + 0.02);
      if (Math.hypot(cx - p.x, cz - p.z) < Math.hypot(ax - p.x, az - p.z)) { p.x = cx; p.z = cz; } else { p.x = ax; p.z = az; }
    }
    const lo = TABLE_Y + (Math.hypot(p.x - this.home.x, p.z - this.home.z) < 0.05 ? 0.022 : T.droneMinM), hi = TABLE_Y + T.droneMaxM;
    if (p.y < lo) { p.y = damp(p.y, lo, 10, 1 / T.stepHz); if (this.vel.y < 0) this.vel.y = 0; }
    if (p.y > hi) { p.y = hi; if (this.vel.y > 0) this.vel.y = 0; }
  }
}
