// The skate controller. Pure simulation, fixed step, no rendering.
import { T, F, gravity, ollieSpeed } from './tuning.js';
import { TRICK, pickFlip, pickGrab, pickGrind } from './tricks.js';
import { clamp, lerp, approach, damp, wrap, sat, turnTo } from './util.js';

export const noInput = () => ({ x: 0, y: 0, jump: false, jumpP: false, flipP: false, grab: false, grabP: false, boost: false, boostP: false, act: false, actP: false, manualP: false, poseP: false });

const N3 = { x: 0, y: 1, z: 0 };
const G1 = {};

export class Skater {
  constructor(world, opts = {}) {
    this.w = world;
    this.events = [];
    this.assist = { balance: true, autoPush: false, noBail: false, ...(opts.assist || {}) };
    this.perks = opts.perks || {};
    this.reset(0, 0, 0);
    this.fizz = 40;
    this.score = 0;
    this.best = 0;
    this.stats = { tricks: 0, bails: 0, grindM: 0, airSec: 0, dist: 0, skitchSec: 0, combos: 0 };
  }
  reset(x, z, yaw, y) {
    this.x = x; this.z = z; this.yaw = yaw;
    this.y = y ?? this.w.height(x, z);
    this.vx = this.vy = this.vz = 0;
    this.mode = 'ride';
    this.steer = 0; this.time = this.time || 0;
    this.airT = 0; this.coyote = 0; this.jumpBuf = -1; this.trickBuf = null; this.holdT = 0; this.cut = true; this.popped = false;
    this.flip = null; this.flipT = 0; this.flipDur = 0; this.grab = null; this.grabT = 0;
    this.spin = 0; this.spinVis = 0; this.bigAir = false; this.fakie = false;
    this.rail = null; this.railT = 0; this.railDir = 1; this.grindKind = 'fifty'; this.grindT = 0; this.railCool = 0; this.lastRail = null;
    this.manual = 0; this.manualT = 0; this.manualBuf = 0; this.bal = 0; this.balV = 0;
    this.pushing = false; this.pushPh = 0; this.brake = false; this.sliding = false; this.slideDir = 1; this.boosting = false;
    this.car = null; this.skitchT = 0; this.bailT = 0; this.bailDur = T.bailSec; this.mercy = 0;
    this.slope = 0; this.surf = 'road'; this.ground = null; this.charge = 0;
    this.combo = { list: [], base: 0, mult: 0, grace: 0, seen: {}, kinds: {} };
    this.nFlip = 0; this.nGrab = 0; this.takeoff = { x, y: this.y, z }; this.peak = this.y;
    this.poseT = -1; this.wobble = 0; this.airFrom = null;
    this.lastSafe = { x, y: this.y, z, yaw };
    this.safeT = 0;
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  get grounded() { return this.mode === 'ride'; }
  emit(type, d = {}) { d.type = type; d.x ??= this.x; d.y ??= this.y; d.z ??= this.z; this.events.push(d); return d; }
  clearInput() { this.jumpBuf = -1; this.trickBuf = null; this.manualBuf = 0; }

  // ---------- combo ----------
  addTrick(id, pts, name, o = {}) {
    const t = TRICK[id], c = this.combo;
    const n = c.seen[id] = (c.seen[id] || 0) + 1;
    const same = c.kinds[t.kind] = (c.kinds[t.kind] || 0) + 1;
    // Variety pays: repeats lose value, and a long run of one kind stops raising the multiplier.
    const k = t.kind === 'bonus' ? 1 : Math.max(0.2, T.repeatFalloff ** (n - 1)) * Math.max(0.4, T.kindFalloff ** Math.max(0, same - 2));
    const p = Math.round((pts ?? t.pts) * k);
    const e = { id, name: name || t.name, pts: p, kind: t.kind };
    c.list.push(e); c.base += p;
    if (!o.noMult && (t.kind === 'bonus' || (n === 1 && same <= 3) || c.mult === 0)) c.mult = Math.min(T.maxMultiplier, c.mult + 1);
    c.grace = T.comboGraceSec;
    if (t.kind !== 'bonus') this.stats.tricks++;
    this.emit('trick', { trick: e, i: t.i });
    return e;
  }
  extend(e, pts) { if (!e) return; e.acc = (e.acc || 0) + pts; const w = Math.floor(e.acc); if (w >= 1) { e.acc -= w; e.pts += w; this.combo.base += w; } }
  get comboMult() { return 1 + Math.max(0, this.combo.mult - 1) * T.multStep; }
  get comboValue() { return Math.round(this.combo.base * this.comboMult); }
  bank() {
    const c = this.combo;
    if (!c.list.length) return;
    const value = Math.round(this.comboValue / 10) * 10;
    const only = c.list.length === 1 && c.list[0].id === 'ollie';
    if (!only && value > 0) {
      this.score += value; this.stats.combos++;
      if (value > this.best) this.best = value;
      this.fizz = Math.min(T.fizzMax, this.fizz + value * T.fizzPerPoint * (this.perks.fizz || 1));
      this.emit('bank', { value, n: c.list.length, mult: this.comboMult, list: c.list });
    }
    this.dropCombo();
  }
  dropCombo() { this.combo = { list: [], base: 0, mult: 0, grace: 0, seen: {}, kinds: {} }; }

  // ---------- main step ----------
  step(dt, inp) {
    this.time += dt;
    this.mercy -= dt; this.railCool -= dt; this.poseT -= dt;
    this.wobble = damp(this.wobble, 0, 3, dt);
    if (inp.jumpP) this.jumpBuf = this.time;
    if (inp.flipP) this.trickBuf = { k: 'flip', t: this.time, x: inp.x, y: inp.y };
    else if (inp.grabP) this.trickBuf = { k: 'grab', t: this.time, x: inp.x, y: inp.y };
    if (this.trickBuf && this.time - this.trickBuf.t > (F.buffer ? T.trickBufferMs / 1000 : 0) + 1e-9 && this.trickBuf.t !== this.time) this.trickBuf = null;
    const px = this.x, pz = this.z;
    switch (this.mode) {
      case 'ride': this.stepRide(dt, inp); break;
      case 'air': this.stepAir(dt, inp); break;
      case 'grind': this.stepGrind(dt, inp); break;
      case 'skitch': this.stepSkitch(dt, inp); break;
      case 'bail': this.stepBail(dt, inp); break;
    }
    this.spinVis = this.mode === 'air' ? this.spin : damp(this.spinVis, 0, 18, dt);
    if (this.mode !== 'bail') this.stats.dist += Math.hypot(this.x - px, this.z - pz);
    if (!this.boosting) this.fizz = Math.min(T.fizzMax, this.fizz + (this.fizz < 30 ? T.fizzRegenPerSec * dt : 0));
    if (!Number.isFinite(this.x + this.y + this.z + this.vx + this.vy + this.vz)) { const s = this.lastSafe; this.reset(s.x, s.z, s.yaw); }
  }
  buffered() { return this.jumpBuf >= 0 && (this.jumpBuf === this.time || (F.buffer && this.time - this.jumpBuf <= T.jumpBufferMs / 1000 + 1e-9)); }

  // ---------- ground ----------
  stepRide(dt, inp) {
    let sp = this.speed;
    const rough = this.surf === 'grass' ? 1 : this.surf === 'sand' ? 2 : 0;
    let thr = inp.y;
    if (this.assist.autoPush && thr > -0.3) thr = Math.max(thr, 0.85);
    this.steer = damp(this.steer, inp.x, T.steerResponse, dt);
    if (Math.abs(inp.x) < 0.01 && Math.abs(this.steer) < 0.01) this.steer = 0;

    // boost
    const wantBoost = inp.boost && this.fizz > 0.5;
    if (inp.boostP) {
      if (this.fizz > 8) { this.addSpeed(T.fizzBurst); this.fizz -= 4; this.emit('boost'); sp = this.speed; }
      else this.emit('refuse', { what: 'fizz' });
    }
    this.boosting = wantBoost && (this.boosting || this.fizz > 8 || inp.boostP);

    // slope
    this.w.normal(this.x, this.z, this.y + T.stepUpM, N3);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const along = -(N3.x * fx + N3.z * fz) / Math.max(0.3, N3.y); // rise per metre forward
    this.slope = damp(this.slope, Math.atan(along), 20, dt);

    // steering (input +x = right = negative yaw)
    const rate = lerp(T.turnRateLow, T.turnRateHigh, sat(sp / T.turnRateRefSpeed)) * (this.perks.turn || 1);
    this.brake = thr < -0.3 && sp > 0.5;
    const wasSliding = this.sliding;
    this.sliding = (this.brake && sp > 6.5 && Math.abs(inp.x) > 0.5) || (this.sliding && this.brake && sp > 3);
    if (this.sliding && !wasSliding) { this.slideDir = inp.x > 0 ? -1 : 1; if (this.time - (this.slideT || -9) > 0.6) this.emit('slide'); this.slideT = this.time; }
    if (sp < 1.2 && thr <= 0.1) {
      this.yaw -= this.steer * T.pivotRate * dt * (thr < -0.3 ? 1.3 : 1);
      if (thr < -0.3 && Math.abs(inp.x) < 0.3) this.yaw += T.pivotRate * 0.9 * dt; // kick turn on the spot
    } else this.yaw -= this.steer * rate * (this.sliding ? 1.35 : 1) * dt;
    this.yaw = wrap(this.yaw);

    // longitudinal
    const top = rough === 2 ? T.sandTopSpeed : rough ? T.grassTopSpeed : T.pushTopSpeed * (this.perks.speed || 1);
    let fwd = sp;
    const pushing = (thr > 0.2 || this.boosting) && !this.manual;
    if (pushing && fwd < top) {
      if (fwd < T.startKickSpeed && !rough) { fwd = Math.min(top, Math.max(fwd, T.startKickSpeed * 0.6) + 0.6); if (!this.pushing) this.emit('push'); }
      fwd = Math.min(top, fwd + T.pushAccel * (this.perks.accel || 1) * Math.max(thr, 0.7) * dt * (fwd < 5 ? 1.3 : 1));
    }
    const anim = pushing && fwd < top + 0.5 && !this.boosting;
    if (anim) { const before = this.pushPh; this.pushPh += dt / T.pushPeriodSec; if (Math.floor(before) !== Math.floor(this.pushPh) || !this.pushing) this.emit('push'); }
    else if (!pushing) this.pushPh = 0;
    this.pushing = anim;
    if (this.boosting) {
      this.fizz = Math.max(0, this.fizz - T.fizzDrainPerSec * dt);
      const bt = rough ? top + 4 : T.fizzTopSpeed * (this.perks.speed || 1);
      if (fwd < bt) fwd = Math.min(bt, fwd + T.fizzAccel * dt);
      if (this.fizz <= 0) this.boosting = false;
    }
    // gravity along the slope
    const gAcc = -along * T.slopeGravity / (1 + along * along);
    fwd += gAcc * dt;
    let drag = T.rollDrag + T.airDragK * fwd * fwd;
    if (rough) drag += rough === 2 ? T.sandDrag : T.grassDrag;
    if (rough && fwd < top) drag = 1;
    if (fwd > T.pushTopSpeed && !this.boosting && gAcc <= 0.5) drag += T.overSpeedDrag;
    if (this.brake) drag += this.sliding ? T.slideDecel : T.brakeDecel * -thr;
    if (pushing && fwd <= top && gAcc > -3) drag = Math.min(drag, rough ? drag : 0.2);
    if (this.ground && this.ground.shape === 'quarter') drag *= 0.3;
    fwd -= drag * dt;
    if (fwd < 0) {
      // rolled back down a slope: swing round
      if (along > 0.12 && fwd < -0.8) { this.yaw = wrap(this.yaw + Math.PI); fwd = -fwd; this.emit('kickturn'); }
      else fwd = Math.max(0, fwd);
    }
    fwd = Math.min(fwd, T.maxSpeed);

    // velocity follows heading with grip
    const dx = Math.sin(this.yaw), dz = Math.cos(this.yaw);
    if (sp > 0.5) {
      const cur = Math.atan2(this.vx, this.vz);
      let diff = wrap(this.yaw - cur);
      if (Math.abs(diff) > 2.5) diff = 0;
      const k = 1 - Math.exp(-(this.sliding ? T.slideGrip : T.grip) * dt);
      const ny = cur + diff * k;
      this.vx = Math.sin(ny) * fwd; this.vz = Math.cos(ny) * fwd;
    } else { this.vx = dx * fwd; this.vz = dz * fwd; }

    // manual
    if (inp.manualP) {
      if (this.manual) this.endManual();
      else if (fwd > T.manualMinSpeed) this.startManual(inp.y > 0.5 ? 2 : 1);
      else this.emit('refuse', { what: 'manual' });
    }
    if (this.manual) {
      this.manualT += dt;
      this.extend(this.manualE, T.manualPointsPerSec * dt);
      if (fwd < T.manualMinSpeed * 0.7 || this.brake || rough) this.endManual();
      else if (this.balance(dt, -this.bal * 0.5, this.manualT, 0.8)) { this.wobble = 1; this.endManual(); this.emit('wobble'); }
    }
    if (inp.poseP && this.poseT <= -0.5) { this.poseT = 1.3; this.emit('pose'); }

    // jump / trick from the ground
    if (this.buffered()) { this.ollie(inp, 1); return; }
    if (this.trickBuf && this.trickBuf.k === 'flip') { this.ollie(inp, 1, true); this.startFlip(this.trickBuf); this.trickBuf = null; return; }
    if (this.trickBuf && this.trickBuf.k === 'grab') { this.ollie(inp, 1, true); return; }

    // combo grace
    if (this.combo.list.length && !this.manual) {
      this.combo.grace -= dt;
      if (this.combo.grace <= 0 || !F.comboGrace) this.bank();
    }

    this.moveGround(dt);
    this.safeT -= dt;
    if (this.safeT <= 0 && this.mode === 'ride' && !rough && (!this.ground || this.ground.safe)) { this.safeT = 1; Object.assign(this.lastSafe, { x: this.x, y: this.y, z: this.z, yaw: this.yaw }); }
  }
  addSpeed(v) {
    const sp = this.speed, n = Math.min(T.maxSpeed, sp + v);
    const dx = sp > 0.5 ? this.vx / sp : Math.sin(this.yaw), dz = sp > 0.5 ? this.vz / sp : Math.cos(this.yaw);
    this.vx = dx * n; this.vz = dz * n;
  }
  startManual(k) { this.manual = k; this.manualT = 0; this.bal = (this.nFlip % 2 ? 0.08 : -0.08); this.balV = 0; this.manualE = this.addTrick(k === 2 ? 'nosemanual' : 'manual'); this.emit('manual'); }
  endManual() { if (!this.manual) return; this.manual = 0; this.manualE = null; this.combo.grace = T.comboGraceSec; }
  // Returns true when balance is lost.
  balance(dt, ctl, t, k = 1) {
    const free = T.balanceFreeSec * (this.assist.balance ? 2.2 : 1) * (this.perks.balance || 1);
    if (t < free) { this.bal = damp(this.bal, Math.sin(t * 3) * 0.1, 3, dt); return false; }
    const hard = (1 + (t - free) * 0.35) * k * (this.assist.balance ? 0.6 : 1);
    const dir = this.bal >= 0 ? 1 : -1;
    this.balV += (dir * T.balanceDriftK * hard * (0.6 + Math.abs(this.bal)) + Math.sin(this.time * 2.7) * 0.5) * dt * 2;
    this.balV -= ctl * T.balanceControl * dt * 2;
    this.balV *= Math.exp(-1.5 * dt);
    this.bal += this.balV * dt;
    return Math.abs(this.bal) >= 1;
  }

  walls(step) {
    let worst = 0, wn = null;
    this.w.onContact = (nx, nz, s) => {
      const into = -(this.vx * nx + this.vz * nz);
      if (into > 0) {
        if (into > worst) { worst = into; wn = { nx, nz, s }; }
        this.vx += nx * into; this.vz += nz * into;
      }
    };
    const r = this.w.collide(this, T.radiusM, step);
    this.w.onContact = null;
    if (!r) return null;
    const out = wn || { nx: r.nx, nz: r.nz, s: r.solid };
    out.into = worst;
    return out;
  }

  moveGround(dt) {
    const ox = this.x, oz = this.z, oy = this.y, sp0 = this.speed;
    const prev = this.ground;
    if (prev && prev.shape === 'quarter' && sp0 > 4) {
      const into = this.vx * prev.s + this.vz * prev.c;
      const lz = prev.s * (this.x - prev.x) + prev.c * (this.z - prev.z);
      if (into > 3 && lz > prev.hz - 0.75 && this.y > prev.lo + (prev.y1 - prev.lo) * 0.5) { this.launch(prev, 1); return; }
    }
    this.x += this.vx * dt; this.z += this.vz * dt;
    const hit = this.walls(T.stepUpM);
    if (hit && hit.into > 0) {
      const head = hit.into / Math.max(sp0, 0.01);
      if (hit.into > T.wallBailSpeed && head > 0.8 && !hit.s.soft) { this.emit('bonk', { power: 1 }); this.bail('wall', T.wallDamage); return; }
      if (hit.into > 2.5) this.emit('bonk', { power: sat(hit.into / T.wallBailSpeed) });
      // slide along: turn heading toward the remaining motion, or away from the wall
      const sp = this.speed;
      if (sp > 1.5) this.yaw = turnTo(this.yaw, Math.atan2(this.vx, this.vz), 8 * dt + 0.02);
      else if (head > 0.5) {
        const tx = -hit.nz, tz = hit.nx, side = (Math.sin(this.yaw) * tx + Math.cos(this.yaw) * tz) >= 0 ? 1 : -1;
        this.yaw = turnTo(this.yaw, Math.atan2(tx * side + hit.nx * 0.3, tz * side + hit.nz * 0.3), 5 * dt);
      }
    }
    const g = this.w.ground(this.x, this.z, this.y + T.stepUpM, G1);
    const moved = Math.hypot(this.x - ox, this.z - oz);
    // leaving a ramp lip
    if (prev && prev !== g.solid && prev.launch !== false && (prev.shape === 'kicker' || prev.launch) && sp0 > 3) {
      const rise = this.rampRise(prev);
      if (rise > 0.12 && g.y < oy + 0.05) { this.launch(prev, rise); return; }
    }
    const drop = oy - g.y;
    if (drop > Math.max(T.snapDownM, moved * 1.2) || (drop > 0.08 && this.vyUp > 1.5 && sp0 > 8)) {
      this.toAir(false);
      this.vy = Math.max(0, this.vyUp || 0) * 0.8;
      this.coyote = F.coyote ? T.coyoteMs / 1000 : 0;
      return;
    }
    this.vyUp = moved > 1e-4 && g.solid === prev ? ((g.y - oy) / Math.max(dt, 1e-4)) : 0;
    if (drop < -0.1 && (!g.solid || g.solid.shape === 'box')) this.emit('kerb');
    if (drop > 0.1 && (!prev || prev.shape === 'box')) this.emit('kerb');
    this.y = g.y; this.ground = g.solid; this.surf = g.surf;
  }
  rampRise(s) {
    // rise per metre in the direction of travel on solid s
    const sp = this.speed || 1, ux = this.vx / sp, uz = this.vz / sp;
    const l = (x, z) => { const dx = x - s.x, dz = z - s.z; return this.w.topLocal(s, clamp(s.c * dx - s.s * dz, -s.hx, s.hx), clamp(s.s * dx + s.c * dz, -s.hz, s.hz)); };
    // step back inside
    let bx = this.x, bz = this.z;
    for (let i = 0; i < 6 && !this.w.inside(s, bx, bz, -0.05); i++) { bx -= ux * 0.1; bz -= uz * 0.1; }
    return (l(bx, bz) - l(bx - ux * 0.4, bz - uz * 0.4)) / 0.4;
  }
  launch(s, rise) {
    const sp = this.speed;
    this.toAir(false);
    this.airFrom = s;
    if (s.shape === 'quarter') {
      // vert air: go up, come back down into the ramp
      const nx = -s.s, nz = -s.c; // downhill direction in world (local -z)
      const into = -(this.vx * nx + this.vz * nz);
      const tx = this.vx + nx * into, tz = this.vz + nz * into;
      this.vy = clamp(into * 0.5 + 4, 7, 10.5) * (s.power || 1);
      this.vx = tx * 0.6 + nx * 1.8; this.vz = tz * 0.6 + nz * 1.8;
      this.x += nx * 0.2; this.z += nz * 0.2;
      this.vert = { nx, nz };
      this.y = Math.max(this.y, s.y1);
    } else {
      this.vy = Math.min(13, sp * rise * T.rampLaunchK + T.rampPopBonus) * (s.power || 1);
      if (s.minVy) this.vy = Math.max(this.vy, s.minVy);
      if (s.mega) { const k = Math.max(sp, 15) / Math.max(sp, 0.1); this.vx *= k; this.vz *= k; }
      this.y = Math.max(this.y, Math.min(s.y1, this.y + 0.3));
    }
    this.bigAir = true; this.popped = false;
    this.coyote = F.coyote ? T.coyoteMs / 1000 : 0;
    this.emit('launch', { power: this.vy });
  }

  // ---------- air ----------
  toAir(popped) {
    if (this.manual) { this.manual = 0; this.manualE = null; }
    this.mode = 'air'; this.airT = 0; this.popped = popped; this.vy = 0; this.spin = 0; this.bigAir = false; this.vert = null;
    this.flip = null; this.grab = null; this.pushing = false; this.boosting = false; this.brake = false; this.sliding = false;
    this.takeoff = { x: this.x, y: this.y, z: this.z }; this.peak = this.y; this.airFrom = this.ground; this.airTricks = 0;
    this.cut = true; this.holdT = 0; this.ground = null; this.lastFlipEnd = -1; this.hopped = null;
  }
  ollie(inp, k = 1, auto = false) {
    const s = this.ground;
    let extra = 0;
    if (s && (s.shape === 'kicker' || s.launch || s.shape === 'ramp' || s.shape === 'quarter')) extra = Math.max(0, this.rampRise(s)) * this.speed * 0.8;
    if (s && s.shape === 'quarter' && this.rampRise(s) > 0.8) { this.jumpBuf = -1; this.launch(s, 1); this.vy += 1.5; this.addTrick('ollie'); return; }
    const keepVy = this.mode === 'air' ? Math.max(0, this.vy) : 0;
    const wasBig = this.mode === 'air' && this.bigAir, from = this.airFrom, tk = this.takeoff;
    if (this.mode !== 'air' || !wasBig) this.toAir(true);
    else { this.airFrom = from; this.takeoff = tk; }
    this.vy = Math.max(ollieSpeed() * k * (this.perks.pop || 1) + extra, keepVy + (wasBig ? 2.5 : 0));
    if (extra > 2) this.bigAir = true;
    this.popped = true; this.coyote = 0; this.jumpBuf = -1;
    this.cut = auto || !F.varJump || wasBig; this.holdT = 0;
    this.addTrick('ollie', 50, null, { noMult: this.combo.list.length > 0 });
    this.emit('ollie');
  }
  startFlip(b) {
    const id = b.id || pickFlip(b.x, b.y, this.nFlip++, this.bigAir);
    this.flip = id; this.flipT = 0;
    this.flipDur = T.flipSec * TRICK[id].dur * (this.perks.flip || 1);
    // fit the flip into the air that is left when that is nearly possible
    const left = this.timeToLand();
    if (left < this.flipDur + 0.12 && left > this.flipDur * 0.62) this.flipDur = Math.max(0.26, Math.min(this.flipDur, left - 0.12 > 0.3 ? left - 0.12 : left - 0.03));
    this.emit('flip', { id });
  }
  timeToLand() {
    const g = gravity(), gf = g * T.fallGravityK;
    const floor = this.w.height(this.x + this.vx * 0.3, this.z + this.vz * 0.3, this.y + 0.5);
    let t = 0, y = this.y, vy = this.vy;
    if (vy > 0) { t = vy / g; y += (vy * vy) / (2 * g); vy = 0; }
    const h = Math.max(0, y - floor);
    return t + (vy + Math.sqrt(vy * vy + 2 * gf * h)) / gf;
  }
  endFlip() { this.addTrick(this.flip); this.flip = null; this.airTricks++; this.lastFlipEnd = this.time; this.emit('catch'); }
  endGrab() {
    if (!this.grab) return;
    this.addTrick(this.grab, TRICK[this.grab].pts + Math.round(this.grabT * 300));
    this.grab = null; this.airTricks++; this.lastFlipEnd = this.time;
  }

  stepAir(dt, inp) {
    this.airT += dt; this.coyote -= dt; this.holdT += dt;
    if (inp.manualP) this.manualBuf = this.time + T.manualBufferMs / 1000;
    this.stats.airSec += dt;
    if (this.coyote > 0 && this.buffered()) {
      if (this.vert) { this.vy += 1.5; this.coyote = 0; this.jumpBuf = -1; this.emit('ollie'); }
      else this.ollie(inp, 1);
    }
    if (!this.cut && !inp.jump && this.holdT >= T.minHoldSec) { this.cut = true; if (this.vy > 0 && !this.bigAir) this.vy *= T.tapCutFactor; }

    // tricks
    if (this.flip) { this.flipT += dt; if (this.flipT >= this.flipDur) this.endFlip(); }
    if (this.grab) {
      this.grabT += dt;
      if ((!inp.grab && this.grabT >= T.grabMinSec) || (this.vy < 0 && this.timeToLand() < 0.08)) this.endGrab();
    }
    const b = this.trickBuf;
    if (b && !this.flip && !this.grab) {
      if (b.k === 'flip') {
        if (this.coyote > 0 && !this.bigAir) this.ollie(inp, 1, true);
        if (this.vy > 0 || this.timeToLand() > 0.26) { this.startFlip(b); this.trickBuf = null; }
      } else if (this.vy > 0 || this.timeToLand() > 0.2) {
        if (this.coyote > 0 && !this.bigAir) this.ollie(inp, 1, true);
        this.grab = b.id || pickGrab(b.x, b.y, this.nGrab++, this.bigAir); this.grabT = 0; this.trickBuf = null;
        this.emit('grab', { id: this.grab });
      }
    }
    if (!this.bigAir && this.airT > 0.25 && this.vy > -2 && this.timeToLand() + this.airT > T.spinAssistMinAirSec + 0.35) this.bigAir = true;

    // steering or spinning
    if (this.bigAir) {
      if (Math.abs(inp.x) > 0.3) this.spin -= inp.x * T.spinRate * dt;
      else if (F.spinAssist) this.spin = approach(this.spin, Math.round(this.spin / Math.PI) * Math.PI, 5 * dt);
    } else {
      this.steer = damp(this.steer, inp.x, T.steerResponse, dt);
      const a = -this.steer * T.airTurnRate * dt, c = Math.cos(a), s = Math.sin(a);
      const vx = this.vx * c + this.vz * s, vz = -this.vx * s + this.vz * c;
      this.vx = vx; this.vz = vz; this.yaw = wrap(this.yaw + a);
    }

    const g = gravity() * (this.vy < 0 ? T.fallGravityK : 1) * (this.bigAir ? 0.82 : 1);
    this.vy = Math.max(-T.maxFallSpeed, this.vy - g * dt);
    const oy = this.y;
    this.x += this.vx * dt; this.z += this.vz * dt; this.y += this.vy * dt;
    this.peak = Math.max(this.peak, this.y);
    this.slope = damp(this.slope, 0, 6, dt);

    const sp0 = this.speed;
    const hit = this.walls(F.ledgePop ? T.ledgePopM : 0.2);
    if (hit && hit.into > 0) {
      if (hit.into > T.wallBailSpeed + 2 && hit.into / Math.max(sp0, 0.01) > 0.85) { this.emit('bonk', { power: 1 }); this.bail('wall', T.wallDamage); return; }
      if (hit.into > 3) this.emit('bonk', { power: sat(hit.into / 12) });
      if (this.speed > 1.5 && !this.vert) this.yaw = Math.atan2(this.vx, this.vz);
    }

    if (F.autoGrind && this.tryGrind(inp)) return;

    const gr = this.w.ground(this.x, this.z, Math.max(oy, this.y) + (F.ledgePop ? T.ledgePopM : 0.2), G1);
    if (this.y <= gr.y) {
      if (this.vy > 0) this.y = gr.y; // clipped up onto a lip or rising slope
      else this.land(gr, inp);
    }
  }

  land(gr, inp) {
    const impact = -this.vy, drop = this.takeoff.y - gr.y, airT = this.airT;
    this.y = gr.y; this.ground = gr.solid; this.surf = gr.surf;
    let sketchy = false;
    if (this.flip) {
      const left = this.flipDur - this.flipT;
      if (left <= T.flipLandGraceSec + (this.assist.noBail ? 1 : 0.06)) { this.endFlip(); sketchy = left > T.flipLandGraceSec; }
      else { this.mode = 'ride'; this.vy = 0; this.bail('flip'); return; }
    }
    this.endGrab();
    // spins
    const halves = Math.round(Math.abs(this.spin) / Math.PI);
    const off = Math.abs(Math.abs(this.spin) - halves * Math.PI);
    if (halves >= 1) this.addTrick('spin', 100 * halves + (halves > 2 ? 100 * (halves - 2) : 0), `${this.spin > 0 ? 'BS' : 'FS'} ${halves * 180}`);
    if (off > 1.0) sketchy = true;
    this.spinVis = this.spin - Math.round(this.spin / Math.PI) * Math.PI;
    if (halves % 2) this.fakie = !this.fakie;
    this.spin = 0;
    if (this.vert) {
      const sp = clamp(impact * 0.75, 5, 13);
      const tx = this.vx - this.vert.nx * (this.vx * this.vert.nx + this.vz * this.vert.nz), tz = this.vz - this.vert.nz * (this.vx * this.vert.nx + this.vz * this.vert.nz);
      this.vx = this.vert.nx * sp + tx; this.vz = this.vert.nz * sp + tz;
      this.yaw = Math.atan2(this.vx, this.vz);
      this.fakie = false;
    } else {
      // landing on a down slope keeps speed
      this.w.normal(this.x, this.z, this.y + 0.3, N3);
      const sp = this.speed;
      if (sp > 1) {
        const along = -(N3.x * this.vx + N3.z * this.vz) / sp / Math.max(0.3, N3.y);
        if (along < -0.1) this.addSpeed(Math.min(5, impact * -along * 0.9));
        this.yaw = Math.atan2(this.vx, this.vz);
      }
    }
    if (airT > 1.15) this.addTrick('bigair', 150 + Math.round(airT * 150), `Big Air ${airT.toFixed(1)}s`);
    if (drop > 3) this.addTrick('drop', 150 + Math.round(drop * 50), `${Math.round(drop)}m Drop`);
    if (this.airTricks && this.time - this.lastFlipEnd < T.perfectLandMs / 1000 && !sketchy && this.lastFlipEnd > 0 && airT > 0.5) {
      this.addTrick('perfect', 100, null, { noMult: true }); this.addSpeed(0.8);
    }
    if (this.hopped) { this.addTrick('carhop', 400, this.hopped); this.hopped = null; }
    this.mode = 'ride'; this.vy = 0; this.vyUp = 0; this.vert = null;
    if (sketchy) { this.wobble = 1; this.vx *= 0.85; this.vz *= 0.85; }
    this.combo.grace = T.comboGraceSec;
    this.emit('land', { impact, airT, drop, sketchy, from: this.takeoff, big: this.bigAir });
    this.bigAir = false;
    if ((inp.manualP || this.manualBuf > this.time) && this.speed > T.manualMinSpeed) { this.manualBuf = 0; this.startManual(1); }
  }

  // ---------- grinding ----------
  findRail(maxD = T.grindSnapM) {
    const list = this.w.cell(this.x, this.z, this.w.rgrid);
    let best = null, bd = 1e9;
    const sp = this.speed;
    for (const r of list) {
      if (r.off || (r === this.lastRail && this.railCool > 0)) continue;
      const rx = this.x - r.a[0], rz = this.z - r.a[2];
      const t = rx * r.dx + rz * r.dz;
      if (t < -0.4 || t > r.hl + 0.4) continue;
      const tc = clamp(t, 0, r.hl);
      const d = Math.abs(rx * r.dz - rz * r.dx);
      if (d > maxD) continue;
      const y = r.a[1] + r.dy * tc, dy = this.y - y;
      if (dy > T.grindSnapDownM || dy < -T.grindSnapUpM) continue;
      if (this.vy > 2.5 && dy < -0.15) continue;
      if (this.vy > 4) continue;
      let dir = 1, ang = 0;
      if (sp > 1) {
        const c = (this.vx * r.dx + this.vz * r.dz) / sp;
        dir = c >= 0 ? 1 : -1; ang = Math.acos(clamp(Math.abs(c), 0, 1));
        if (ang > (T.grindMaxAngleDeg * Math.PI) / 180) continue;
      } else dir = Math.sin(this.yaw) * r.dx + Math.cos(this.yaw) * r.dz >= 0 ? 1 : -1;
      const remain = dir > 0 ? r.hl - tc : tc;
      if (remain < 1.0) continue;
      const score = d + Math.abs(dy) * 0.5;
      if (score < bd) { bd = score; best = { r, t: tc, dir, ang }; }
    }
    return best;
  }
  tryGrind(inp) {
    if (this.noGrind || (this.airT < 0.06 && this.popped)) return false;
    if (this.flip && this.flipDur - this.flipT > 0.16) return false;
    const f = this.findRail();
    if (!f) return false;
    if (f.r.ledge && !this.popped && this.airFrom === f.r.ledge) return false;
    if (this.flip) this.endFlip();
    this.endGrab();
    const halves = Math.round(Math.abs(this.spin) / Math.PI);
    if (halves >= 1) this.addTrick('spin', 100 * halves, `${halves * 180}`);
    this.spin = 0; this.spinVis = 0; this.vert = null; this.bigAir = false;
    if (this.hopped) { this.addTrick('carhop', 400, this.hopped); this.hopped = null; }
    this.mode = 'grind'; this.rail = f.r; this.railT = f.t; this.railDir = f.dir;
    this.gSpeed = clamp(Math.max(this.speed, T.grindMinSpeed) + T.grindBoost, T.grindMinSpeed, T.maxSpeed);
    this.grindKind = pickGrind(inp.x, inp.y, f.ang, this.nGrind = (this.nGrind || 0) + 1);
    this.grindT = 0; this.bal = (f.r.id % 2 ? 0.1 : -0.1); this.balV = 0;
    this.grindE = this.addTrick(this.grindKind);
    this.vy = 0;
    this.emit('grind', { kind: this.grindKind, surf: f.r.kind, from: this.takeoff });
    this.placeOnRail();
    return true;
  }
  placeOnRail() {
    const r = this.rail;
    this.x = r.a[0] + r.dx * this.railT; this.z = r.a[2] + r.dz * this.railT; this.y = r.a[1] + r.dy * this.railT;
    this.vx = r.dx * this.railDir * this.gSpeed; this.vz = r.dz * this.railDir * this.gSpeed;
    this.yaw = Math.atan2(r.dx * this.railDir, r.dz * this.railDir);
    this.slope = Math.atan(r.dy * this.railDir);
  }
  leaveRail() {
    this.lastRail = this.rail; this.railCool = T.grindCooldownSec + 0.15;
    const r = this.rail; this.rail = null; this.grindE = null;
    this.toAir(false); this.airFrom = r;
  }
  stepGrind(dt, inp) {
    const r = this.rail;
    this.grindT += dt;
    this.gSpeed += (-r.dy * this.railDir * T.slopeGravity - T.grindDrag + (inp.boost && this.fizz > 1 ? 4 : 0)) * dt;
    this.boosting = inp.boost && this.fizz > 1;
    if (this.boosting) this.fizz = Math.max(0, this.fizz - T.fizzDrainPerSec * 0.6 * dt);
    this.gSpeed = clamp(this.gSpeed, 3.5, T.maxSpeed);
    const d = this.gSpeed * dt;
    this.railT += d * this.railDir; this.stats.grindM += d;
    this.extend(this.grindE, T.grindPointsPerSec * dt * (this.perks.grind || 1));
    // switch grind mid-rail
    if (this.trickBuf && this.trickBuf.k === 'grab') {
      const order = ['fifty', 'boardslide', 'nosegrind', 'five0', 'smith'];
      this.grindKind = order[(order.indexOf(this.grindKind) + 1) % order.length];
      this.grindE = this.addTrick(this.grindKind); this.trickBuf = null; this.emit('grind', { kind: this.grindKind, surf: r.kind, swap: true });
    }
    const jump = this.buffered(), flip = this.trickBuf && this.trickBuf.k === 'flip';
    if (jump || flip) {
      this.placeOnRail();
      this.leaveRail();
      const side = -inp.x; // steer off
      const lx = Math.cos(this.yaw), lz = -Math.sin(this.yaw);
      const push = side * 2.6;
      this.vx += lx * push; this.vz += lz * push;
      this.ollie(inp, 0.95, !!flip);
      if (flip) { this.startFlip(this.trickBuf); this.trickBuf = null; }
      return;
    }
    if (this.balance(dt, this.assist.balance ? -this.bal * 0.8 : inp.x, this.grindT)) {
      this.placeOnRail(); this.leaveRail();
      if (this.assist.balance || this.assist.noBail) { this.wobble = 1; this.vy = 2; this.emit('wobble'); }
      else this.bail('balance');
      return;
    }
    if (this.railT < 0 || this.railT > r.hl || r.off) {
      const over = this.railT < 0 ? -this.railT : this.railT - r.hl;
      const next = this.railDir > 0 ? r.next : r.prev;
      if (next && !r.off) {
        const end = this.railDir > 0 ? r.b : r.a;
        this.rail = next; this.railDir = next.a === end || (Math.abs(next.a[0] - end[0]) < 0.01 && Math.abs(next.a[2] - end[2]) < 0.01) ? 1 : -1;
        this.railT = this.railDir > 0 ? over : next.hl - over;
        this.placeOnRail(); return;
      }
      this.railT = clamp(this.railT, 0, r.hl); this.placeOnRail();
      this.leaveRail(); this.vy = 1.8; this.coyote = F.coyote ? T.coyoteMs / 1000 : 0;
      return;
    }
    this.placeOnRail();
  }

  // ---------- skitching ----------
  startSkitch(car) {
    this.endManual();
    this.mode = 'skitch'; this.car = car; this.skitchT = 0; this.skitchOff = 0; this.pushing = false; this.boosting = false; this.sliding = false; this.brake = false;
    this.skitchE = this.addTrick('skitch', 150, car.skitchName || 'Skitching');
    this.emit('skitch', { car });
  }
  endSkitch(boost = true) {
    if (this.mode !== 'skitch') return;
    const car = this.car; this.car = null; this.mode = 'ride'; this.skitchE = null;
    this.combo.grace = T.comboGraceSec + 0.3;
    if (boost) this.addSpeed(T.skitchReleaseBoost);
    this.lastCar = car; this.carCool = this.time + 0.8;
    this.emit('unskitch', { car });
  }
  stepSkitch(dt, inp) {
    const c = this.car;
    this.skitchT += dt; this.stats.skitchSec += dt;
    if (!c || c.dead || (c.speed < 1.5 && this.skitchT > 1) || this.skitchT > T.skitchMaxSec * (c.skitchMax || 1)) { this.endSkitch(false); return; }
    this.skitchOff = clamp(this.skitchOff - inp.x * 1.5 * dt, -c.hw + 0.3, c.hw - 0.3);
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), back = c.hl + T.skitchGapM;
    const tx = c.x - fx * back + fz * this.skitchOff, tz = c.z - fz * back - fx * this.skitchOff;
    const k = this.skitchT < 0.25 ? 1 - Math.exp(-18 * dt) : 1;
    this.x += (tx - this.x) * k; this.z += (tz - this.z) * k;
    const g = this.w.ground(this.x, this.z, this.y + 0.6, G1);
    this.y = g.y; this.ground = g.solid; this.surf = g.surf;
    this.yaw = c.yaw; this.vx = fx * c.speed; this.vz = fz * c.speed; this.steer = inp.x;
    this.slope = c.slope || 0;
    this.extend(this.skitchE, T.skitchPointsPerSec * dt);
    if (this.buffered() || (this.trickBuf && this.trickBuf.k === 'flip')) {
      this.endSkitch(true); this.ollie(inp, 1.15, !this.buffered() && !!this.trickBuf);
      return;
    }
    if ((inp.actP && this.skitchT > 0.25) || inp.y < -0.5) this.endSkitch(inp.y >= -0.5);
  }

  // ---------- bailing ----------
  bail(cause, dmg = 0) {
    if (this.mode === 'bail') return;
    if (this.god) { this.flip = null; this.grab = null; this.wobble = 1; if (this.mode === 'ride') this.vy = 0; return; }
    const lost = this.comboValue;
    this.dropCombo();
    this.mode = 'bail'; this.bailT = 0; this.bailDur = T.bailSec; this.cause = cause;
    this.flip = this.grab = this.rail = this.car = null; this.manual = 0; this.spin = 0; this.spinVis = 0; this.boosting = this.pushing = this.sliding = this.brake = false; this.vert = null;
    this.vx *= 0.6; this.vz *= 0.6; this.vy = Math.max(this.vy, 0) * 0.3;
    this.stats.bails++; this.clearInput();
    this.emit('bail', { cause, lost, dmg });
  }
  stepBail(dt, inp) {
    this.bailT += dt;
    const g = this.w.ground(this.x, this.z, this.y + 0.4, G1);
    if (this.y > g.y + 0.01 || this.vy > 0) { this.vy -= gravity() * dt; this.y = Math.max(g.y, this.y + this.vy * dt); if (this.y <= g.y) this.vy = 0; }
    else { this.y = g.y; const k = Math.exp(-4 * dt); this.vx *= k; this.vz *= k; }
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.walls(0.4);
    this.slope = damp(this.slope, 0, 8, dt);
    const skip = this.bailT > T.bailSkipSec && (inp.jumpP || inp.flipP || inp.y > 0.5) && this.bailT > T.bailSec * 0.75;
    if ((this.bailT >= this.bailDur || skip) && this.y <= g.y + 0.05) {
      this.mode = 'ride'; this.vx = this.vz = this.vy = 0; this.mercy = T.mercySec; this.ground = g.solid; this.surf = g.surf; this.vyUp = 0;
      this.clearInput();
      this.emit('getup');
    }
  }
}
