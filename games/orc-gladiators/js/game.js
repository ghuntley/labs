// The player's hands on the arena: movement, targeting and commands. No DOM.
import { T, F } from './tuning.js';
import { CLASSES } from './data.js';
import { OP, WARES, command, setPose, needsTarget } from './sim.js';
import { clamp, dist, angleTo, wrap, turn } from './util.js';

export const noInput = () => ({ x: 0, z: 0, turn: 0, steer: false, free: false, jump: false });
const G = 2 * T.jumpHeightM / (T.jumpApexS * T.jumpApexS), V0 = 2 * T.jumpHeightM / T.jumpApexS;
export const JUMP = { g: G, v0: V0 };
export const STALL = { x: Math.sin(0.3) * 25.5, z: Math.cos(0.3) * 25.5 };

export class Game {
  constructor(sim, me, link = null) {
    this.sim = sim; this.me = me; this.link = link;
    this.vx = 0; this.vz = 0; this.vy = 0; this.y = 0; this.jumpBuf = 0;
    this.roll = null; this.force = null; this.faceT = 0; this.faceTo = 0;
    this.acc = 0; this.out = []; this.queue = null; this.tabbed = []; this.tabT = 0;
    this.refuseT = 0; this.time = 0; this.predicted = []; this.wish = { x: 0, z: 0 };
    this.stats = { casts: 0, rolls: 0, jumps: 0, refusals: 0 };
    this.chase = false; this.autoChase = false; this.pendingWarp = 0;
    this.snapshot();
  }
  get remote() { return !!this.sim.mirror; }
  get pilot() { return !!(this.me.bot || this.me.pilot); }
  /** Whether the player, not the autopilot, handles the time between waves. */
  get handsOn() { return !this.pilot || this.me.manualPrep > this.sim.wave; }
  emit(e, o = {}) { o.e = e; this.out.push(o); }

  clearInput() { this.jumpBuf = 0; this.queue = null; this.me.queued = null; this.vx = this.vz = 0; this.chase = false; }

  cmd(c) {
    if (this.remote) { this.link.send(c); this.me.holdT = 0.45; return true; }
    return command(this.sim, this.me, c);
  }

  // ------------------------------------------------------------ targeting
  get target() { const t = this.sim.unit(this.me.target); return t && !t.dead ? t : null; }
  select(id, attack = false) {
    const t = id ? this.sim.unit(id) : null;
    if (t && (t.dead || (t.team === 0 && !t.hero))) return;
    const h = this.me, auto = !!t && t.team === 1 && (attack || (h.auto && h.target !== 0));
    if ((t?.id || 0) === h.target && auto === h.auto) return;
    this.cmd([OP.AIM, t?.id || 0, auto ? 1 : 0]);
    h.target = t?.id || 0; h.auto = auto;
    if (!auto) this.chase = false;
    this.emit('select', { d: h.target });
  }
  /** Enemies ordered the way a player expects Tab to walk them. */
  candidates(yaw, range = T.tabRangeM) {
    const h = this.me, cone = T.tabConeDeg * Math.PI / 180;
    return this.sim.foes.map(f => {
      const d = dist(h, f) - f.r, off = Math.abs(wrap(angleTo(h, f) - yaw));
      return { f, d, v: d + (off > cone ? 25 : off * 8) + (f.cast?.kick ? -3 : 0) };
    }).filter(c => c.d <= range).sort((a, b) => a.v - b.v);
  }
  tab(yaw = this.me.face) {
    const list = this.candidates(yaw);
    if (!list.length) { this.refuse('No target'); return null; }
    if (this.time - this.tabT > 4) this.tabbed = [];
    this.tabT = this.time;
    let pick = list.find(c => c.f.id !== this.me.target && !this.tabbed.includes(c.f.id));
    if (!pick) { this.tabbed = []; pick = list.find(c => c.f.id !== this.me.target) || list[0]; }
    if (this.me.target) this.tabbed.push(this.me.target);
    this.tabbed.push(pick.f.id);
    this.select(pick.f.id);
    return pick.f;
  }
  selectAlly(i) {
    const party = [this.me, ...this.sim.heroes.filter(o => o !== this.me)];
    if (party[i] && !party[i].dead) this.select(party[i].id);
  }

  // ------------------------------------------------------------ abilities
  refuse(why, slot = -1) {
    this.stats.refusals++;
    this.emit('refuse', { why, slot, quiet: this.time - this.refuseT < T.refuseGapMs / 1000 && this.refuseT > 0 });
    this.refuseT = this.time;
    return false;
  }
  /** Choose whom an ability lands on, helping out where the player has not chosen. */
  aim(a, yaw) {
    const sim = this.sim, h = this.me, cur = this.target;
    if (a.kind === 'interrupt') {
      if (cur?.cast?.kick && dist(h, cur) - cur.r <= a.range) return cur.id;
      const k = sim.foes.filter(f => f.cast?.kick && dist(h, f) - f.r <= a.range).sort((p, q) => (q.def.boss ? 1 : 0) - (p.def.boss ? 1 : 0) || dist(h, p) - dist(h, q))[0];
      if (k && F.autoTarget) return k.id;
    }
    if (!needsTarget(a)) return cur?.id || 0;
    if (cur && cur.team === 1) {
      // a melee swing at a distant target takes whoever is in reach instead
      if (F.autoTarget && a.range < 6 && dist(h, cur) - cur.r > a.range + 4) { const n = sim.foesNear(h, a.range)[0]; if (n) return n.id; }
      return cur.id;
    }
    if (!F.autoTarget) return 0;
    const list = this.candidates(yaw, Math.max(a.range, 12));
    return (list.find(c => c.d <= a.range) || list[0])?.f.id || 0;
  }

  use(slot, yaw = this.me.face) {
    const sim = this.sim, h = this.me, a = h.kit[slot];
    if (!a) return false;
    if (sim.phase === 'won' || sim.phase === 'lost') return false;
    if (this.pilot) return false;
    const tid = this.aim(a, yaw);
    const onGcd = a.gcd !== false, walking = a.cast && (this.wish.x || this.wish.z || this.y > 0);
    if (walking && !h.dead && sim.level >= a.lvl) return this.refuse('Can’t do that while moving', slot);
    if (this.force || (onGcd && (h.gcd > 0 || h.cast))) {
      const why = sim.check(h, slot, tid, T.rangeSlackM);
      const left = this.force ? this.force.dur - this.force.t : h.cast ? h.cast.dur - h.cast.t : h.gcd;
      if (why && why !== 'Not ready yet' && !why.startsWith('Not enough')) return this.refuse(why, slot);
      if (F.queue && left * 1000 <= T.queueMs) { this.queue = { slot, yaw, t: T.queueMs / 1000 + 0.15 }; this.emit('queued', { slot }); return true; }
      return this.refuse('Not ready yet', slot);
    }
    const why = sim.check(h, slot, tid, T.rangeSlackM * 0.8);
    if (why) {
      if (why === 'Out of range') { this.select(tid, true); if (this.autoChase) this.chase = true; }
      return this.refuse(why, slot);
    }
    const t = sim.unit(tid);

    if (needsTarget(a)) {
      if (a.kind !== 'interrupt' || !this.target || this.target.team === 0) { h.target = tid; h.auto = true; }
      this.faceTo = angleTo(h, t); this.faceT = 0.6;
      if (F.autoFace) h.face = this.faceTo;
    }
    this.stats.casts++;
    if (a.kind === 'roll') this.startRoll();
    const keep = h.target, keepAuto = h.auto;
    if (!this.remote) {
      setPose(sim, h, h.x, h.z, h.face, a.cast ? false : h.moving);
      const ok = sim.use(h, slot, tid);
      if (a.kind === 'interrupt') { h.target = keep; h.auto = keepAuto; }
      return ok;
    }
    // remote: answer at once, the hub confirms
    this.cmd([OP.USE, slot, tid]);
    if (a.kind === 'interrupt') this.cmd([OP.AIM, keep, keepAuto ? 1 : 0]);
    const haste = sim.hasteOf(h);
    if (onGcd) h.gcd = h.gcdMax = T.gcdS / haste * (h.cls === 1 ? 0.85 : 1);
    if (a.cast) { h.cast = { slot, id: a.id, t: 0, dur: a.cast / haste, tid, local: true }; h.stopT = 0; this.predict({ e: 'castStart', s: h.id, k: a.id, d: tid }); }
    else {
      if (a.cd) h.cds[slot] = a.cd * (slot > 6 ? 1 : 1 - h.s.cdr);
      if (a.cost > 0) h.res -= a.cost;
      if (a.kind === 'roll') { sim.dropBuff(h, 'web'); if (h.cast) { h.cast = null; h.stopT = 0.4; } }
      this.predict({ e: 'act', s: h.id, k: a.id, d: tid, slot });
    }
    return true;
  }
  predict(e) { this.predicted.push({ e: e.e, k: e.k, t: this.time }); this.out.push({ ...e, local: true }); }
  stopCast() {
    const h = this.me;
    if (!h.cast) return;
    if (this.remote) { this.cmd([OP.STOP]); h.cast = null; h.stopT = 0.4; h.gcd = Math.min(h.gcd, 0.2); this.predict({ e: 'castStop', s: h.id }); }
    else this.sim.cancelCast(h);
  }
  startRoll() {
    const h = this.me, w = this.wish;
    const a = w.x || w.z ? Math.atan2(w.x, w.z) : h.face;
    this.roll = { x: Math.sin(a), z: Math.cos(a), t: 0 }; h.face = a; this.faceT = 0; this.chase = false; this.stats.rolls++;
  }
  jump() { this.jumpBuf = T.jumpBufferMs / 1000; }

  choose(i) { const h = this.me; if (!h.offer) return false; this.cmd([OP.BOON, i]); if (this.remote) { h.offer = null; h.chose = true; } return true; }
  learn(r, c) { return this.cmd([OP.LEARN, r, c]); }
  buy(kind, i = 0) {
    const h = this.me, sim = this.sim;
    if (sim.phase !== 'prep') return this.refuse('The quartermaster trades between waves');
    if (h.gold < sim.price(h, kind, i)) return this.refuse('Not enough gold');
    if (kind === 'trinket' && h.trinkets.length >= 3) return this.refuse('All three trinket slots are full');
    return this.cmd([OP.BUY, WARES.indexOf(kind), i]);
  }
  sell(i) { return this.cmd([OP.SELL, i]); }
  ready(on = true) { if (this.sim.phase !== 'prep') return; this.cmd([OP.READY, on ? 1 : 0]); this.me.ready = on; }

  // ------------------------------------------------------------ movement
  /** inp: x right, z forward (camera relative), turn (+left), steer locks facing to the camera, free turns the body to travel. */
  move(dt, inp, yaw) {
    const sim = this.sim, h = this.me;
    this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    if (h.dead) { this.vx = this.vz = 0; this.roll = this.force = null; this.y = this.vy = 0; h.y = 0; h.moving = false; this.queue = null; this.wish.x = this.wish.z = 0; this.chase = false; return; }
    const over = sim.phase === 'won' || sim.phase === 'lost';
    if (this.force) {
      const f = this.force; f.t += dt; const k = Math.min(1, f.t / f.dur);
      h.x = f.x0 + (f.x1 - f.x0) * k; h.z = f.z0 + (f.z1 - f.z0) * k;
      this.y = f.kind === 'leap' ? Math.sin(k * Math.PI) * 2.2 : 0; h.y = this.y;
      if (k >= 1) { this.force = null; this.y = h.y = 0; this.vx = this.vz = 0; if (f.kind === 'leap') this.emit('land', { s: h.id }); }
      return;
    }
    if (inp.turn) yaw = wrap(yaw + inp.turn * T.turnRateRadS * dt);
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
    let ix = over ? 0 : inp.x, iz = over ? 0 : inp.z;
    const mag = Math.min(1, Math.hypot(ix, iz)), len = Math.hypot(ix, iz) || 1;
    ix /= len; iz /= len;
    let wx = fx * iz + rx * ix, wz = fz * iz + rz * ix, m = mag;
    if (mag > 0) this.chase = false;
    else if (this.chase && !over) {
      const t = this.target, C = CLASSES[h.cls];
      if (!t || t.team !== 1) this.chase = false;
      else if (dist(h, t) - t.r > (C.melee ? C.range * 0.6 : C.range - 3)) { const a = angleTo(h, t); wx = Math.sin(a); wz = Math.cos(a); m = 1; iz = 1; }
      else this.chase = false;
    }
    this.wish.x = m > 0 ? wx : 0; this.wish.z = m > 0 ? wz : 0;
    const speed = sim.speedOf(h) * (iz < -0.3 && !inp.free ? T.backpedalFactor : 1);

    if (this.roll) {
      const r = this.roll; r.t += dt;
      const sp = T.rollDistM / T.rollS;
      h.x += r.x * sp * dt; h.z += r.z * sp * dt;
      if (r.t >= T.rollS) { this.roll = null; const c = T.runSpeedMps * (m > 0 ? 1 : T.rollCarry); this.vx = r.x * c; this.vz = r.z * c; }
    } else {
      const tx = wx * speed * m, tz = wz * speed * m;
      const air = this.y > 0;
      const reversing = tx * this.vx + tz * this.vz < 0;
      const rate = T.runSpeedMps / (m > 0 ? T.accelS : T.stopS) * (reversing ? T.turnAccelFactor : 1) * (air ? T.airControl : 1);
      if (!(air && m === 0)) {
        const dx = tx - this.vx, dz = tz - this.vz, d = Math.hypot(dx, dz), st = Math.min(d, rate * dt);
        if (d > 1e-6) { this.vx += dx / d * st; this.vz += dz / d * st; }
      }
      h.x += this.vx * dt; h.z += this.vz * dt;
    }
    // bosses are solid
    for (const u of sim.units) if (u.def?.boss && !u.dead) {
      const dx = h.x - u.x, dz = h.z - u.z, d = Math.hypot(dx, dz), min = u.r + h.r * 0.5;
      if (d < min && d > 1e-4) { h.x = u.x + dx / d * min; h.z = u.z + dz / d * min; }
    }
    { // the quartermaster's stall
      const dx = h.x - STALL.x, dz = h.z - STALL.z, d = Math.hypot(dx, dz);
      if (d < 1.9 && d > 1e-4) { h.x = STALL.x + dx / d * 1.9; h.z = STALL.z + dz / d * 1.9; }
    }
    const p = sim.clampPos(h.x, h.z); h.x = p.x; h.z = p.z;

    // jump
    if (inp.jump) this.jump();
    if (this.jumpBuf > 0 && this.y <= 0 && !this.roll && !sim.rooted(h) && !over) {
      this.jumpBuf = 0; this.vy = V0; this.y = 1e-4; this.stats.jumps++; this.emit('jump', { s: h.id });
      if (h.cast) this.stopCast();
    }
    if (this.y > 0) {
      const g = G * (this.vy < 0 ? T.fallGravityFactor : 1);
      this.y += this.vy * dt - 0.5 * g * dt * dt; this.vy -= g * dt;
      if (this.y <= 0) { this.y = 0; this.vy = 0; this.emit('land', { s: h.id }); }
    }
    h.y = this.y;

    const moving = (m > 0 && speed > 0) || !!this.roll;
    h.moving = moving;
    if (moving && h.cast) this.stopCast();

    // facing
    this.faceT -= dt;
    if (!this.roll && !sim.stunned(h)) {
      const t = this.target;
      let want = null, rate = T.faceRateRadS;
      if (inp.steer || inp.turn) { want = yaw; rate = 40; }
      else if (moving) {
        if (this.faceT > 0 && t && F.autoFace && !CLASSES[h.cls].melee) want = angleTo(h, t);
        else if (inp.free || this.chase) want = Math.atan2(wx, wz);
        else want = yaw + (iz > 0.3 ? -ix * 0.7 : iz < -0.3 ? ix * 0.6 : 0);
      } else if (t && t.team === 1 && F.autoFace && (h.auto || this.faceT > 0 || h.cast)) { want = angleTo(h, t); rate = 12; }
      else if (h.cast && t && t !== h) want = angleTo(h, t);
      if (want !== null) h.face = wrap(turn(h.face, want, rate * dt));
    }
    if (!this.remote) setPose(sim, h, h.x, h.z, h.face, moving);
  }

  // ------------------------------------------------------------ frame
  snapshot() { if (this.remote) return; for (const u of this.sim.units) { u.px = u.x; u.pz = u.z; } }
  get alpha() { return this.remote ? 1 : clamp(this.acc * T.simHz, 0, 1); }

  update(dt, inp, yaw) {
    this.time += dt;
    const sim = this.sim, h = this.me;
    if (this.queue) {
      this.queue.t -= dt;
      const a = h.kit[this.queue.slot];
      if (h.dead || this.queue.t <= 0) this.queue = null;
      else if (!this.force && (a.gcd === false || (h.gcd <= 0 && !h.cast))) { const q = this.queue; this.queue = null; this.use(q.slot, q.yaw); }
    }
    if (this.remote) {
      if (h.warped) { h.warped = false; this.pendingWarp = 0.25; }
      sim.glide(dt);
      this.drain();
      if (this.pendingWarp > 0 && (this.pendingWarp -= dt) <= 0 && !this.force && Math.hypot(h.x - h.tx, h.z - h.tz) > 1.5) { h.x = h.tx; h.z = h.tz; }
      if (h.target && !this.target) { h.target = 0; h.auto = false; }
    } else {
      this.drain();
      const step = 1 / T.simHz; this.acc += dt; let n = 0;
      while (this.acc >= step && n < (this.catchUp || T.maxCatchUpSteps)) { this.snapshot(); sim.step(step); this.acc -= step; n++; }
      if (n && this.acc >= step) this.acc = 0;
      this.drain();

    }
    if (!this.pilot) this.move(dt, inp, yaw);
    return this.out.splice(0);
  }
  drain() {
    const evs = this.sim.events.splice(0), h = this.me;
    for (const e of evs) {
      if (e.s === h.id && !this.pilot) {
        if (e.e === 'no') { this.refuse(e.why, e.slot); continue; }
        if (e.e === 'warp') {
          this.pendingWarp = 0; this.roll = null;
          if (e.t > 0) this.force = { x0: h.x, z0: h.z, x1: e.x, z1: e.z, t: 0, dur: e.t, kind: e.k };
          else { h.x = e.x; h.z = e.z; h.px = h.x; h.pz = h.z; const t = this.target; if (t) h.face = angleTo(h, t); }
        }
        if (this.remote && (e.e === 'act' || e.e === 'castStart' || e.e === 'castStop')) {
          const i = this.predicted.findIndex(p => p.e === e.e && p.k === e.k && this.time - p.t < 1.5);
          if (i >= 0) { this.predicted.splice(i, 1); continue; }
        }
      }
      this.out.push(e);
    }
    if (this.predicted.length > 8) this.predicted.splice(0, this.predicted.length - 8);
  }
}
