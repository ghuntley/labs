// The local soldier: movement, weapons, gadgets and driving. No DOM.
// Everything that changes the shared battle goes through world.cmd().
import { T, F, gravity, jumpSpeed } from '../core/tuning.js';
import { CLASSES, WEAPONS, WID, VEHICLES } from '../core/data.js';
import { POINTS, BASES, ground, BX, BZ, WATER } from '../core/map.js';
import { OP, ACT, HF, DEAD, ALIVE, DOWN, ORDER_FOLLOW, ORDER_NONE } from '../core/sim.js';
import { driveGround } from '../core/bots.js';
import { clamp, lerp, damp, approach, wrap, fx, fz, yawTo, turnTo, lob, lobTimed, lobTime } from '../core/util.js';

export const blankInput = () => ({ mx: 0, mz: 0, lookX: 0, lookY: 0, fire: false, aim: false, jump: false, sprint: false, crouch: false, use: false, pressed: new Set() });

// Ray against an upright soldier. Returns {t, head} or null.
export function rayMan(ox, oy, oz, dx, dy, dz, s, maxT, pad = 0) {
  const lift = s.veh >= 0 ? 1.0 : 0, h = s.crouch ? 1.3 : 1.85, base = s.y + lift;
  const cx = s.x - ox, cz = s.z - oz;
  // head sphere
  const hy = base + h - 0.22 - oy, r = 0.27 + pad;
  const tc = cx * dx + hy * dy + cz * dz;
  if (tc > -1 && tc < maxT + 1) {
    const d2 = cx * cx + hy * hy + cz * cz - tc * tc;
    if (d2 < r * r) { const t = tc - Math.sqrt(r * r - d2); if (t < maxT) return { t: Math.max(0, t), head: true }; }
  }
  const a = dx * dx + dz * dz, R = 0.4 + pad;
  if (a < 1e-8) return null;
  const t = (cx * dx + cz * dz) / a, px = cx - dx * t, pz = cz - dz * t, d2 = px * px + pz * pz;
  if (d2 > R * R) return null;
  const t0 = Math.max(0, t - Math.sqrt((R * R - d2) / a));
  for (const tt of [t0, Math.max(0, t)]) {
    const y = oy + dy * tt - base;
    if (tt <= maxT && y > 0 && y < h - 0.3) return { t: tt, head: false };
  }
  return null;
}
export function rayVeh(ox, oy, oz, dx, dy, dz, v, maxT) {
  const V = VEHICLES[v.type], r = V.radius * (V.air ? 1.3 : 1.05) + 0.2;
  const cx = v.x - ox, cy = v.y + (V.air ? 1 : V.height * 0.5) - oy, cz = v.z - oz;
  const t = cx * dx + cy * dy + cz * dz; if (t < 0 || t - r > maxT) return -1;
  const d2 = cx * cx + cy * cy + cz * cz - t * t; if (d2 > r * r) return -1;
  return Math.max(0, t - Math.sqrt(r * r - d2));
}
export const targetable = (world, s, team) => s.team !== team && s.st === ALIVE && (s.veh < 0 || VEHICLES[world.vehs[s.veh].type].exposed);

export class Player {
  constructor(game) {
    this.g = game;
    this.x = 0; this.y = 0; this.z = 0; this.vx = 0; this.vy = 0; this.vz = 0; this.yaw = 0; this.pitch = 0;
    this.life = -1; this.st = DEAD; this.veh = -1; this.exitN = 0; this.time = 0;
    this.projs = []; this.cls = 0; this.wantCls = 0;
    this.v = { x: 0, y: 0, z: 0, yaw: 0, tyaw: 0, pitch: 0, roll: 0, speed: 0, vy: 0, type: 0 };
    this.stats = { shots: 0, hits: 0, swings: 0, jumps: 0, throws: 0, gadgets: 0, orders: 0, mounts: 0, switches: 0 };
    this.assist = false;
    this.resetBody();
  }
  get world() { return this.g.world; }
  get me() { return this.g.me; }
  get C() { return CLASSES[this.cls]; }
  get W() { return WEAPONS[this.quick ? this.C.melee : this.C.w[this.slot]]; }
  cmd(op, ...a) { return this.world.cmd(this.me, op, ...a); }
  ev(type, o = {}) { this.g.local(type, o); }

  resetBody() {
    Object.assign(this, { vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, grounded: true, coyote: 0, jumpBuf: -9, queued: null, slot: 0, quick: false,
      cool: 0, swing: null, combo: 0, comboT: -9, reloadT: 0, draw: 0, drawing: false, ads: 0, guard: false, sprinting: false, crouch: false, crouchK: 0,
      stamina: T.staminaMax, stamT: 0, swapT: 0, chan: null, chargeT: 0, chargeHit: null, lungeT: 0, tossT: 0, castT: 0, giveT: 0, eye: T.eyeM, stepOff: 0, landV: 0,
      act: 0, actN: 0, actT: 0, fireCd: 0, fire2Cd: 0, gadCd: 0, stride: 0, airT: 0, ctx: null, aimPt: null, wasFire: false, spawnLock: 0, zoomK: 1, recoil: 0, sinceShot: 9 });
    const C = this.C;
    this.ammo = C.w.map(i => ({ mag: WEAPONS[i].mag || 0, res: WEAPONS[i].reserve || 0 }));
    this.throws = C.throws; this.bandages = T.bandages;
  }
  clearInput() { this.queued = null; this.jumpBuf = -9; this.drawing = false; this.draw = 0; this.guard = false; if (this.chan) this.chan = null; this.giveT = 0; }
  setAct(a) { this.act = a; this.actN = (this.actN + 1) & 3; this.actT = 0; }

  // Reconcile with the authoritative record.
  sync() {
    const me = this.me; if (!me) return;
    if (me.st !== DEAD && (me.life !== this.life || this.idx !== me.i || this.src !== this.world)) {
      const same = this.src !== this.world && this.st === ALIVE && me.st === ALIVE && this.adoptKeep;
      this.life = me.life; this.idx = me.i; this.src = this.world; this.adoptKeep = false;
      if (!same) {
        this.cls = me.cls; this.resetBody();
        this.x = me.x; this.y = me.y; this.z = me.z; this.yaw = me.yaw; this.pitch = 0; this.veh = -1; this.exitN = me.exitN || 0;
        this.ev('spawned');
      }
    }
    if (me.st !== this.st) {
      const was = this.st; this.st = me.st;
      if (me.st !== ALIVE) { this.clearInput(); this.swing = null; this.chargeT = 0; this.reloadT = 0; this.quick = false; }
      if (me.st === ALIVE && was === DOWN) { this.cool = 0.4; this.swapT = 0.4; }
      if (me.st === DOWN) { this.vx = this.vz = 0; }
    }
    if (me.st === ALIVE) {
      if (me.veh !== this.veh) {
        if (me.veh >= 0) {
          const v = this.world.vehs[me.veh];
          Object.assign(this.v, { x: v.x, y: v.y, z: v.z, yaw: v.yaw, tyaw: v.tyaw ?? v.yaw, pitch: 0, roll: 0, speed: 0, vy: 0, type: v.type, i: v.i });
          this.yaw = v.yaw; this.pitch = VEHICLES[v.type].air ? -0.1 : -0.12; this.fireCd = 0.5; this.fire2Cd = 0.5;
          this.clearInput(); this.swing = null; this.reloadT = 0; this.quick = false; this.chargeT = 0; this.ads = 0;
          this.stats.mounts++; this.ev('mounted', { v: v.i });
        } else {
          this.x = me.hx ?? me.x; this.y = me.hy ?? me.y; this.z = me.hz ?? me.z; this.vx = this.vz = this.vy = 0; this.pitch = 0; this.grounded = false; this.exitN = me.exitN || 0;
          this.ev('dismounted');
        }
        this.veh = me.veh;
      }
    } else if (this.veh >= 0) { this.veh = -1; this.x = me.hx ?? me.x; this.y = me.hy ?? me.y; this.z = me.hz ?? me.z; }
  }

  eyePos() { return [this.x, this.y + this.eye + this.stepOff, this.z]; }
  aimDir(yaw = this.yaw, pitch = this.pitch) { const c = Math.cos(pitch); return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c]; }

  look(dx, dy) {
    if (this.st === DEAD) { this.yaw -= dx; return; }
    let k = 1 / this.zoomK;
    if (this.assist && F.aimAssist && this.assistOn) k *= T.assistSlowMul;
    this.yaw = wrap(this.yaw - dx * k);
    const lim = this.veh >= 0 ? [-1.2, 0.6] : this.st === DOWN ? [-0.6, 0.9] : [-1.45, 1.45];
    if (this.veh >= 0 && VEHICLES[this.v.type].air) lim[1] = 0.8;
    this.pitch = clamp(this.pitch + dy * k, lim[0], lim[1]);
  }

  // ------------------------------------------------------------ per step
  update(dt, inp) {
    this.time += dt; this.actT += dt; this.sinceShot += dt;
    this.sync();
    this.stepProjs(dt);
    const me = this.me; if (!me || this.world.over) { this.vx = this.vz = 0; return; }
    if (this.gadCd > 0) this.gadCd -= dt;
    if (this.st === DEAD) return;
    if (this.st === DOWN) {
      this.eye += (0.45 - this.eye) * damp(6, dt);
      const sp = 0.8; this.physics(dt, inp.mx * sp, inp.mz * sp);
      if (inp.jump || inp.pressed.has('giveup') || this.givingUp) { this.giveT += dt; if (inp.pressed.has('giveup')) this.givingUp = true; if (this.giveT >= T.giveUpHoldS) { this.giveT = -5; this.givingUp = false; this.cmd(OP.GIVEUP); } }
      else this.giveT = 0;
      this.push(); return;
    }
    this.givingUp = false;
    if (inp.pressed.has('order')) this.order();
    if (inp.pressed.has('follow')) { const q = this.world.squads[me.squad]; this.cmd(OP.ORDER, q.order === ORDER_FOLLOW ? ORDER_NONE : ORDER_FOLLOW); this.stats.orders++; }
    if (inp.pressed.has('barrage')) this.callBarrage();
    if (this.veh >= 0) this.drive(dt, inp); else this.onFoot(dt, inp);
    this.wasFire = inp.fire;
    this.push();
  }
  // Offline the sim reads our body directly.
  push() {
    const me = this.me;
    if (this.world.mirror) {
      if (this.src !== this.world || me.life !== this.life) return;
      me.x = this.x; me.y = this.y; me.z = this.z; me.yaw = this.yaw;
      if (this.veh >= 0 && me.veh === this.veh) { const v = this.world.vehs[this.veh]; v.buf.length = 0; Object.assign(v, { x: this.v.x, y: this.v.y, z: this.v.z, yaw: this.v.yaw, tyaw: this.v.tyaw, pitch: this.v.pitch, speed: this.v.speed }); }
      return;
    }
    me.x = this.x; me.y = this.y; me.z = this.z; me.vx = this.vx; me.vz = this.vz; me.yaw = this.yaw; me.pitch = this.pitch;
    if (this.guard && !me.guard) me.guardT = this.world.t;
    me.guard = this.guard; me.crouch = this.crouch; me.sprint = this.sprinting; me.alt = this.slot === 1; me.act = this.act; me.actN = this.actN;
    if (this.veh >= 0) { const v = this.world.vehs[this.veh]; Object.assign(v, { x: this.v.x, y: this.v.y, z: this.v.z, yaw: this.v.yaw, tyaw: this.v.tyaw, pitch: this.v.pitch, speed: this.v.speed }); }
  }

  physics(dt, mx, mz) {
    const w = this.world.world;
    // wish direction in world space; mz>0 is forward
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    let tx = cy * mx - sy * mz, tz = -sy * mx - cy * mz;
    const sp = Math.hypot(this.vx, this.vz), ts = Math.hypot(tx, tz);
    let rate;
    if (!this.grounded) rate = T.walkMps / T.accelS * T.airControl * (ts > 0.1 ? 1 : 0.05);
    else if (ts < 0.1) rate = T.walkMps / T.stopS;
    else { rate = T.sprintMps / T.accelS; if ((tx * this.vx + tz * this.vz) < 0) rate *= T.turnAccelMul; }
    if (sp > ts + 0.5 && ts > 0.1 && sp > T.walkMps && (tx * this.vx + tz * this.vz) > 0) rate = Math.min(rate, (sp - ts + 2) / T.carryDecayS * (this.grounded ? 3 : 1));
    if (this.chargeT > 0 || this.lungeT > 0) rate = 0;
    const dx = tx - this.vx, dz = tz - this.vz, dl = Math.hypot(dx, dz), mxd = rate * dt;
    if (dl <= mxd) { this.vx = tx; this.vz = tz; } else { this.vx += dx / dl * mxd; this.vz += dz / dl * mxd; }

    const ox = this.x, oz = this.z;
    this.x += (this.vx + this.kx) * dt; this.z += (this.vz + this.kz) * dt;
    const e = Math.exp(-T.knockDecayK * dt); this.kx *= e; this.kz *= e;
    const h = this.crouch ? 1.3 : T.bodyHeightM, step = F.stepUp ? T.stepUpM : 0.05;
    const hit = w.collide(this, T.bodyRadiusM, h, this.grounded ? step : 0.3);
    this.wall = hit;
    // engines block the way
    for (const v of this.world.vehs) {
      if (!v.alive || VEHICLES[v.type].air && v.y - this.y > 2) continue;
      const r = VEHICLES[v.type].radius * 0.8 + 0.3, ddx = this.x - v.x, ddz = this.z - v.z, d = Math.hypot(ddx, ddz);
      if (d < r && d > 1e-3 && Math.abs(v.y - this.y) < 2.5) { this.x = v.x + ddx / d * r; this.z = v.z + ddz / d * r; }
    }
    if (hit && dt > 0 && this.chargeT <= 0) { const rvx = (this.x - ox) / dt - this.kx, rvz = (this.z - oz) / dt - this.kz; if (Math.hypot(rvx, rvz) < Math.hypot(this.vx, this.vz)) { this.vx = rvx; this.vz = rvz; } }

    // vertical
    const g = gravity();
    if (!this.grounded) {
      this.vy = Math.max(-T.maxFallMps, this.vy - g * (this.vy < 0 ? T.fallGravityMul : 1) * dt);
      const ny = this.y + this.vy * dt;
      if (this.vy > 0) { const c = w.blocked(this.x, ny, this.z, 0.25, h, h - 0.3); if (c && c.y0 > this.y + 1) this.vy = 0; }
      this.y += this.vy * dt; this.airT += dt;
    }
    const fl = w.floor(this.x, this.z, this.y + (this.grounded ? step : 0.35), 0.25);
    if (this.grounded) {
      if (fl < this.y - 0.6) { this.grounded = false; this.vy = 0; this.coyote = F.coyote ? T.coyoteMs / 1000 : 0; this.airT = 0; }
      else { if (fl > this.y + 0.08) this.stepOff -= fl - this.y; this.y = fl; }
    } else {
      this.coyote -= dt;
      if (this.y <= fl && this.vy <= 0) {
        this.landV = -this.vy; this.y = fl; this.vy = 0; this.grounded = true;
        if (this.airT > 0.25) this.ev('land', { v: this.landV });
        this.airT = 0;
      }
    }
    this.stepOff *= Math.exp(-T.stepDampK * dt);
    if (this.stepOff < -1) this.stepOff = -1;
  }

  onFoot(dt, inp) {
    const P = inp.pressed, me = this.me, C = this.C;
    this.cool -= dt; this.swapT -= dt; this.tossT -= dt; this.castT -= dt;
    let W = this.W;

    // ---- buffered actions
    const tryAct = name => {
      if (this.perform(name)) return;
      if (F.actionBuffer && this.busy()) this.queued = { name, until: this.time + T.actionBufferMs / 1000 + (this.swing ? 0.25 : 0) };
    };
    for (const a of ['swap', 'slot1', 'slot2', 'melee', 'throw', 'gadget', 'reload', 'bandage']) if (P.has(a)) tryAct(a);
    if (P.has('fire')) { if (this.W.kind === 'melee' || !this.W.drawS) { if (this.canAttack()) this.attack(); else if (F.actionBuffer) this.queued = { name: 'fire', until: this.time + T.actionBufferMs / 1000 + (this.W.kind === 'melee' ? 0.15 : 0) }; else if (this.dry()) this.ev('refuse'); } }
    if (this.queued) {
      if (this.time > this.queued.until) this.queued = null;
      else if (this.queued.name === 'fire') { if (this.canAttack()) { this.queued = null; this.attack(); } }
      else if (!this.busy()) { const n = this.queued.name; this.queued = null; this.perform(n); }
    }
    W = this.W;
    if (inp.fire && !P.has('fire') && this.canAttack() && (W.auto || W.kind === 'melee' || (inp.autoFire && !W.drawS))) this.attack();

    // ---- bow
    if (W.drawS) {
      if ((inp.fire || (P.has('fire') && inp.tapShot)) && !this.drawing && this.canAttack()) { this.drawing = true; this.draw = 0; this.setAct(ACT.draw); this.ev('draw'); this.cancelChan(); }
      if (this.drawing) {
        this.draw = Math.min(1, this.draw + dt / W.drawS);
        if (!inp.fire || (inp.autoFire && this.draw >= 1)) { this.drawing = false; if (this.draw > 0.2 || inp.tapShot) this.loose(Math.max(this.draw, inp.tapShot ? 0.6 : 0)); else this.act = 0; this.draw = 0; }
      }
    } else this.drawing = false;

    // ---- guard / aim
    const melee = W.kind === 'melee';
    const wantGuard = melee && inp.aim && !this.quick && this.chargeT <= 0 && !(this.swing && !this.swing.done);
    if (wantGuard && !this.guard) { this.ev('guard'); if (this.swing) { this.swing = null; } this.cancelChan(); }
    this.guard = wantGuard;
    const wantAds = !melee && inp.aim && this.reloadT <= 0 && this.swapT <= 0;
    this.adsOn = wantAds;
    this.ads += ((wantAds ? 1 : 0) - this.ads) * damp(T.adsDampK, dt);
    this.zoomK = 1 + ((W.zoom || 1) - 1) * this.ads;

    // ---- swing timeline
    if (this.swing) {
      const s = this.swing; s.t += dt;
      if (!s.done && s.t >= s.W.windS && this.lungeT > 0) s.t = s.W.windS; // the blow lands as the lunge arrives
      else if (!s.done && s.t >= s.W.windS) { s.done = true; this.strike(s.W); this.setAct(ACT.strike); }
      if (s.t >= s.W.windS + s.W.recS) { this.swing = null; if (this.quick) { this.quick = false; this.swapT = 0.15; } }
    }
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) { const a = this.ammo[this.slot], n = Math.min(W.mag - a.mag, a.res); a.mag += n; a.res -= n; this.reloadT = 0; this.ev('reloaded', { w: W.idx }); }
    } else if (!melee && this.cool <= 0 && !this.swing) {
      const a = this.ammo[this.slot];
      if (a.mag === 0 && a.res > 0 && W.reloadS) this.startReload();
      else if (a.mag === 0 && a.res === 0 && this.sinceShot > 0.6 && this.swapT <= 0) { this.ev('empty'); this.swapTo(C.w.indexOf(C.melee)); }
    }

    // ---- interaction
    this.ctx = this.findContext();
    if (P.has('use')) {
      const c = this.ctx;
      if (!c) this.ev('refuse', { why: 'Nothing to use here' });
      else if (c.kind === 'veh') { this.cmd(OP.ENTER, c.i); this.sync(); if (this.veh >= 0) return; }
      else if (c.kind === 'revive') { this.startChan('revive', C.id === 'surgeon' ? T.surgeonReviveS : T.reviveS, c.i); this.cmd(OP.REVIVE, c.i, 1); }
    }
    if (this.chan) {
      const ch = this.chan; ch.t += dt;
      if (ch.kind === 'revive') {
        const o = this.world.men[ch.i];
        if (o.st !== DOWN || Math.hypot(o.x - this.x, o.z - this.z) > T.reviveRangeM + 1 || (!inp.use && !inp.toggleUse)) this.cancelChan();
        else if (ch.t >= ch.dur) { this.chan = null; this.cmd(OP.REVIVE, ch.i, 0); this.act = 0; }
      } else if (ch.t >= ch.dur) { this.chan = null; this.bandages--; this.cmd(OP.BANDAGE); this.act = 0; this.ev('healed'); }
    }

    // ---- movement
    if (P.has('crouch')) this.crouch = !this.crouch;
    let mx = inp.mx, mz = inp.mz; const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    const wantSprint = inp.sprint && mz > 0.3 && !this.guard && this.ads < 0.5 && !this.drawing && !(this.chan) && this.stamina > (this.sprinting ? 0 : 15);
    if (wantSprint && this.crouch) this.crouch = false;
    this.sprinting = wantSprint && !(this.swing && !this.swing.done);
    if (this.sprinting) { this.stamina = Math.max(0, this.stamina - T.sprintDrainPerS * dt); this.stamT = T.staminaDelayS; }
    else if ((this.stamT -= dt) <= 0) this.stamina = Math.min(T.staminaMax, this.stamina + T.staminaRegenPerS * dt);
    let sp = (this.crouch ? T.crouchMps : this.sprinting ? T.sprintMps : T.walkMps) * C.speed;
    if (this.ads > 0.5 || this.guard || this.drawing) sp *= T.aimMoveMul + (this.guard ? 0.1 : 0);
    if (this.chan) sp *= this.chan.kind === 'revive' ? 0 : 0.6;
    if (mz < 0) sp *= lerp(1, T.backMoveMul, -mz);
    const wet = this.y < WATER - 0.35; if (wet) sp *= T.waterSlowMul;

    if (P.has('jump')) this.jumpBuf = this.time;
    if (this.time - this.jumpBuf <= (F.jumpBuffer ? T.jumpBufferMs / 1000 : dt)) {
      if (this.grounded || this.coyote > 0) {
        this.jumpBuf = -9; this.coyote = 0; this.crouch = false;
        // mantle onto ledges a little too tall to hop
        const up = this.ledge();
        this.vy = up ? Math.sqrt(2 * gravity() * (up + 0.25)) : jumpSpeed();
        this.grounded = false; this.airT = 0; this.stats.jumps++; this.cancelChan(true); this.ev('jump', { mantle: !!up });
      }
    }
    if (this.chargeT > 0) {
      this.chargeT -= dt; this.vx = fx(this.yaw) * T.chargeMps; this.vz = fz(this.yaw) * T.chargeMps;
      for (const o of this.world.men) if (targetable(this.world, o, me.team) && !this.chargeHit.has(o.i) && Math.hypot(o.x - this.x, o.z - this.z) < T.chargeHitM && Math.abs(o.y - this.y) < 2) {
        this.chargeHit.add(o.i); this.dealMelee(o, WEAPONS[WID.charge], 1);
        this.chargeT = Math.min(this.chargeT, 0.04); // pull up short of the one struck
      }
      if (this.wall && this.wall.id !== undefined && isFinite(this.wall.hp) && !this.chargeHit.has('w')) { this.chargeHit.add('w'); this.cmd(OP.SMASH, this.wall.id, 0, WID.charge); this.ev('smash', { x: this.x + fx(this.yaw) * 0.5, y: this.y + 1, z: this.z + fz(this.yaw) * 0.5, mat: this.wall.mat }); }
      if (this.wall && this.chargeT < T.chargeS - 0.1) this.chargeT = 0;
      if (this.chargeT <= 0) { this.vx *= 0.45; this.vz *= 0.45; }
    }
    if (this.lungeT > 0) {
      this.lungeT -= dt; const o = this.world.men[this.lungeAt], d = Math.hypot(o.x - this.x, o.z - this.z);
      if (d < T.lungeStopM || this.lungeT <= 0 || o.st !== ALIVE || (this.swing?.t >= this.swing?.W.windS && d < this.swing.W.reachM * 0.8)) { this.lungeT = 0; this.vx *= 0.3; this.vz *= 0.3; }
      else { this.vx = (o.x - this.x) / d * T.lungeMps; this.vz = (o.z - this.z) / d * T.lungeMps; }
    }
    this.physics(dt, mx * sp, mz * sp);
    this.crouchK += ((this.crouch ? 1 : 0) - this.crouchK) * damp(12, dt);
    const eyeT = lerp(T.eyeM, T.crouchEyeM, this.crouchK) - (this.chan?.kind === 'revive' ? 0.5 : 0);
    this.eye += (eyeT - this.eye) * damp(T.eyeDampK, dt);
    const hs = Math.hypot(this.vx, this.vz);
    if (this.grounded && hs > 1) { this.stride += hs * dt; if (this.stride > (this.sprinting ? 2.6 : 2.1)) { this.stride = 0; this.ev('step', { wet, run: this.sprinting }); } }
    if (this.actT > 0.6 && !this.chan && !this.drawing && this.reloadT <= 0 && this.act !== 0) this.act = 0;
    if (this.assist) this.assistOn = !!this.pickTarget(T.assistConeDeg, 80);
  }
  ledge() {
    const w = this.world.world, ax = this.x + fx(this.yaw) * 0.7, az = this.z + fz(this.yaw) * 0.7;
    const b = w.blocked(ax, this.y, az, 0.3, 1.8, T.stepUpM);
    if (!b || b.tree) return 0;
    const up = b.y1 - this.y;
    if (up > T.mantleM || w.blocked(ax, b.y1, az, 0.3, 1.6, 0.1)) return 0;
    return up;
  }

  busy() { return (this.swing && this.swing.t < this.swing.W.windS + this.swing.W.recS * 0.6) || this.tossT > 0 || this.chargeT > 0; }
  dry() { const W = this.W, a = this.ammo[this.slot]; return W.kind !== 'melee' && a.mag <= 0; }
  canAttack() {
    if (this.cool > 0 || this.swapT > 0 || this.tossT > 0 || this.chargeT > 0 || this.reloadT > 0) return false;
    if (this.swing && this.swing.t < this.swing.W.windS + this.swing.W.recS) return false;
    return !this.dry();
  }
  startChan(kind, dur, i = -1) { this.chan = { kind, dur, t: 0, i }; this.reloadT = 0; this.drawing = false; this.draw = 0; this.setAct(kind === 'revive' ? ACT.revive : ACT.bandage); this.ev('chan', { kind }); }
  cancelChan(onlyRevive) { if (this.chan && (!onlyRevive || this.chan.kind === 'revive')) { this.chan = null; this.act = 0; } }
  startReload() { const W = this.W; this.reloadT = W.reloadS; this.reloadDur = W.reloadS; if (W.reloadS > 0.6) { this.setAct(ACT.reload); this.ev('reload', { w: W.idx }); } }
  swapTo(i) {
    if (i === this.slot || i < 0) return;
    this.slot = i; this.swapT = 0.22; this.reloadT = 0; this.swing = null; this.quick = false; this.drawing = false; this.draw = 0; this.cool = Math.min(this.cool, 0.1); this.guard = false;
    this.stats.switches++; this.ev('swap', { w: this.C.w[i] });
  }
  refuse(why) { this.ev('refuse', { why }); return true; }

  // Returns false when the action should wait in the buffer.
  perform(name) {
    const C = this.C, me = this.me;
    if (this.busy()) return false;
    switch (name) {
      case 'swap': this.swapTo(1 - this.slot); return true;
      case 'slot1': this.swapTo(0); return true;
      case 'slot2': this.swapTo(1); return true;
      case 'reload': {
        const W = this.W, a = this.ammo[this.slot];
        if (W.kind === 'melee' || !W.reloadS) return true;
        if (this.reloadT > 0) return true;
        if (a.mag >= W.mag) return this.refuse('Already loaded');
        if (a.res <= 0) return this.refuse('No ammunition. Find a Warden’s mantlet');
        this.cancelChan(); this.startReload(); return true;
      }
      case 'melee':
        this.cancelChan(); this.swing = null;
        if (this.W.kind !== 'melee') { this.quick = true; this.reloadT = 0; this.drawing = false; this.draw = 0; }
        this.startSwing(); return true;
      case 'throw': {
        if (this.throws <= 0) return this.refuse(`No ${WEAPONS[C.tw].name.toLowerCase()}s left`);
        this.cancelChan(); this.throws--; this.tossT = 0.4; this.cool = Math.max(this.cool, 0.45); this.drawing = false; this.draw = 0; this.swing = null; this.quick = false;
        if (this.reloadT > 0) this.reloadT = 0;
        const W = WEAPONS[C.tw], [ox, oy, oz] = this.eyePos(), d = this.aimDir(this.yaw, this.pitch + 0.12);
        this.launch(C.tw, ox + d[0] * 0.4, oy - 0.1, oz + d[2] * 0.4, d[0] * W.speed + this.vx * 0.5, d[1] * W.speed + 2, d[2] * W.speed + this.vz * 0.5);
        this.stats.throws++; this.setAct(ACT.toss); this.ev('toss', { w: C.tw }); return true;
      }
      case 'gadget': {
        if (this.gadCd > 0) return this.refuse(`${C.gadgetName} in ${Math.ceil(this.gadCd)}s`);
        this.cancelChan();
        let x = this.x, z = this.z;
        if (C.gadget === 'charge') {
          this.chargeT = T.chargeS; this.chargeHit = new Set(); this.swing = null; this.quick = false; this.crouch = false; this.wall = null;
          this.cmd(OP.GADGET, x, this.y, 0, z, this.yaw); this.setAct(ACT.charge);
        } else {
          const reach = C.gadget === 'supply' ? 2.2 : C.gadget === 'mark' ? 0 : 1.3;
          const free = this.world.world.rayBoxes(this.x, this.y + 1, this.z, fx(this.yaw), 0, fz(this.yaw), reach + 0.6);
          const r = Math.max(0, Math.min(reach, free - 0.5)); x += fx(this.yaw) * r; z += fz(this.yaw) * r;
          this.cmd(OP.GADGET, x, this.y, 0, z, this.yaw); this.setAct(ACT.cast); this.castT = 0.45; this.cool = Math.max(this.cool, 0.3);
        }
        this.gadCd = C.gadgetS; this.stats.gadgets++; this.ev('gadgetUsed', { g: C.gadget }); return true;
      }
      case 'bandage':
        if (this.chan) return true;
        if (this.bandages <= 0) return this.refuse('No bandages left');
        if (me.hp >= me.maxHp && !me.bleed) return this.refuse('You are unhurt');
        this.startChan('bandage', T.bandageS); return true;
    }
    return true;
  }

  attack() {
    this.cancelChan();
    const W = this.W;
    if (W.kind === 'melee') return this.startSwing();
    this.loose(1);
  }
  startSwing() {
    const W = this.W;
    this.combo = this.time - this.comboT < T.comboResetS + W.recS ? (this.combo + 1) % 3 : 0; this.comboT = this.time;
    this.swing = { W, t: 0, done: false, n: this.combo }; this.guard = false; this.stats.swings++;
    this.cool = 0;
    if (F.lunge && this.grounded) {
      const o = this.pickTarget(T.lungeConeDeg, T.lungeRangeM + (W.reachM - 2.7));
      if (o && o.veh < 0) { const d = Math.hypot(o.x - this.x, o.z - this.z); if (d > T.lungeStopM + 0.4) { this.lungeT = 0.22; this.lungeAt = o.i; } }
    }
    this.ev('swing', { w: W.idx, n: this.combo });
  }
  // Nearest-to-crosshair enemy inside a cone.
  pickTarget(coneDeg, range, needSight = false) {
    const me = this.me, [ox, oy, oz] = this.eyePos(), d = this.aimDir(); let best = null, bs = 1e9;
    const cosMax = Math.cos(coneDeg * Math.PI / 180);
    for (const o of this.world.men) {
      if (!targetable(this.world, o, me.team)) continue;
      const dx = o.x - ox, dy = o.y + 1.2 - oy, dz = o.z - oz, L = Math.hypot(dx, dy, dz);
      if (L > range || L < 0.01) continue;
      const c = range < 8 ? (dx * fx(this.yaw) + dz * fz(this.yaw)) / (Math.hypot(dx, dz) || 1) : (dx * d[0] + dy * d[1] + dz * d[2]) / L;
      if (c < cosMax) continue;
      const sc = (1 - c) * 20 + L / range;
      if (sc < bs && (!needSight || this.world.world.sees(ox, oy, oz, o.x, o.y + 1.2, o.z, me.team))) { bs = sc; best = o; }
    }
    return best;
  }
  dealMelee(o, W, mul) {
    const dmg = Math.round(W.dmg * mul);
    const y = o.y + (o.veh >= 0 ? 2.2 : 1.25);
    this.stats.hits++;
    this.ev('hit', { s: o.i, x: o.x, y, z: o.z, w: W.idx, dmg, melee: true, heavy: !!W.heavy || mul > 1.1 || W.id === 'charge' || W.id === 'lance', kill: dmg >= o.hp && !o.guard });
    this.cmd(OP.HIT, o.i, o.life, W.idx, dmg, mul > 1.1 ? HF.heavy : 0);
  }
  strike(W) {
    const me = this.me, reach = W.reachM + T.meleeHitPadM, cosA = Math.cos(W.arcDeg * Math.PI / 180);
    const ux = fx(this.yaw), uz = fz(this.yaw), list = [];
    for (const o of this.world.men) {
      if (!targetable(this.world, o, me.team) || Math.abs(o.y - this.y) > 2.2) continue;
      const dx = o.x - this.x, dz = o.z - this.z, d = Math.hypot(dx, dz);
      if (d > reach + (o.veh >= 0 ? 1 : 0)) continue;
      if (d > 0.8 && (dx * ux + dz * uz) / d < cosA) continue;
      if (d > 1 && this.world.world.rayBoxes(this.x, this.y + 1.2, this.z, dx / d, 0, dz / d, d - 0.3, true) < d - 0.3) continue;
      list.push([d, o]);
    }
    list.sort((a, b) => a[0] - b[0]);
    const mul = this.swing && this.swing.n === 2 ? 1.25 : 1;
    for (const [, o] of list.slice(0, W.cleave || 1)) this.dealMelee(o, W, mul);
    let any = list.length > 0;
    for (const v of this.world.vehs) {
      if (!v.alive || v.i === this.veh) continue;
      const V = VEHICLES[v.type], dx = v.x - this.x, dz = v.z - this.z, d = Math.hypot(dx, dz);
      if (d - V.radius > W.reachM * 0.8 || Math.abs(v.y - this.y) > 3 || (d > 1 && (dx * ux + dz * uz) / d < 0.5)) continue;
      if (v.team !== me.team) { if (!any || W.veh > 20) { this.cmd(OP.VHIT, v.i, 0, W.idx, W.veh); this.ev('vhit', { v: v.i, x: v.x - dx / d * V.radius, y: v.y + 1.3, z: v.z - dz / d * V.radius, melee: true }); any = true; } }
      else if (W.repair && v.hp < V.hp) { this.cmd(OP.REPAIR, v.i); this.ev('repair', { v: v.i, x: v.x - dx / d * V.radius, y: v.y + 1.3, z: v.z - dz / d * V.radius }); any = true; }
    }
    if (!any) {
      const [ox, oy, oz] = this.eyePos(), d = this.aimDir(), w = this.world.world;
      let t = w.rayBoxes(ox, oy, oz, d[0], d[1], d[2], W.reachM), dirv = d;
      if (t >= W.reachM) { dirv = [ux, 0, uz]; t = w.rayBoxes(ox, oy - 0.5, oz, ux, 0, uz, W.reachM * 0.8); if (t >= W.reachM * 0.8) return; }
      const b = w.hitBox; if (!b) return;
      this.ev('smash', { x: ox + dirv[0] * t, y: oy + dirv[1] * t - (dirv === d ? 0 : 0.5), z: oz + dirv[2] * t, mat: b.mat ?? (b.rock ? 7 : 0), heavy: !!W.heavy });
      if (b.id !== undefined && isFinite(b.hp)) this.cmd(OP.SMASH, b.id, 0, W.idx);
    }
  }

  loose(charge) {
    const W = this.W, a = this.ammo[this.slot];
    a.mag--; this.cool = W.gapS; this.sinceShot = 0; this.stats.shots++;
    let yaw = this.yaw, pitch = this.pitch;
    const speed = W.drawS ? W.speed * lerp(0.55, 1, charge) : W.speed;
    const dmg = W.drawS ? lerp(W.minDmg, W.dmg, charge * charge) : W.dmg;
    if (this.assist && F.aimAssist) {
      const o = this.pickTarget(T.assistBendDeg + 1.5, W.rangeM, true);
      if (o) {
        const [ox, oy, oz] = this.eyePos(), d = Math.hypot(o.x - ox, o.z - oz), t = d / speed;
        const ty = yawTo(o.x - ox, o.z - oz), tp = Math.atan2(o.y + 1.15 - oy + 0.5 * W.drop * t * t, d), lim = T.assistBendDeg * Math.PI / 180;
        yaw += clamp(wrap(ty - yaw), -lim, lim); pitch += clamp(tp - pitch, -lim, lim);
      }
    }
    const spread = ((W.spreadDeg || 0) * (1 - this.ads * 0.6) + (W.auto || W.id === 'axes' ? Math.min(1, Math.hypot(this.vx, this.vz) / 6) * 0.8 : 0)) * Math.PI / 180;
    if (spread) { const r = this.g.rand; yaw += (r() - 0.5) * 2 * spread; pitch += (r() - 0.5) * 2 * spread; }
    // a touch of loft so mid-range shots fly true to the crosshair
    const zero = W.kind === 'lob' ? 30 : W.drawS ? 45 : 40, zt = zero / speed;
    pitch += Math.atan2(0.5 * W.drop * zt * zt, zero);
    const [ox, oy, oz] = this.eyePos(), d = this.aimDir(yaw, pitch);
    this.launch(W.idx, ox, oy - 0.05, oz, d[0] * speed, d[1] * speed, d[2] * speed, dmg);
    this.recoil = Math.min(1.5, this.recoil + (W.kind === 'lob' ? 1.2 : W.auto ? 0.25 : 0.6));
    if (W.auto) this.pitch = clamp(this.pitch + 0.004, -1.45, 1.45);
    this.setAct(W.id === 'axes' ? ACT.toss : ACT.shoot);
    this.ev('fire', { w: W.idx, charge });
    if (!this.world.mirror) this.me.shieldT = 0;
  }
  launch(w, x, y, z, vx, vy, vz, dmg) {
    const W = WEAPONS[w];
    const p = { w, x, y, z, vx, vy, vz, g: W.drop, t: 0, dmg: dmg ?? W.dmg, mine: true, team: this.me.team, ox: x, oy: y, oz: z };
    this.projs.push(p);
    this.ev('launch', { p });
    return p;
  }
  stepProjs(dt) {
    if (!this.projs.length) return;
    const world = this.world, w = world.world;
    this.projs = this.projs.filter(p => {
      const W = WEAPONS[p.w]; p.t += dt;
      const boom = (x, y, z) => { this.ev('impact', { p, w: p.w, x, y, z }); this.cmd(OP.BLAST, x, y, p.w, z); return false; };
      if (p.rest) { p.fuse -= dt; { const fl = w.floor(p.x, p.z, p.y + 0.2); if (p.y > fl + 0.15) { p.vy -= 20 * dt; p.y = Math.max(fl + 0.15, p.y + p.vy * dt); } } return p.fuse <= 0 ? boom(p.x, p.y + 0.2, p.z) : true; }
      // substeps keep fast bolts honest
      const n = Math.max(1, Math.ceil(Math.hypot(p.vx, p.vy, p.vz) * dt / 3)), h = dt / n;
      for (let i = 0; i < n; i++) {
        p.vy -= p.g * h;
        const sx = p.vx * h, sy = p.vy * h, sz = p.vz * h, len = Math.hypot(sx, sy, sz) || 1e-6, ux = sx / len, uy = sy / len, uz = sz / len;
        let end = w.rayBoxes(p.x, p.y, p.z, ux, uy, uz, len, false, p.team), box = end < len ? w.hitBox : null, man = null, veh = null, head = false;
        if (!W.smoke) {
          for (const o of world.men) {
            if (o.team === p.team || o.st !== ALIVE || Math.abs(o.x - p.x) > len + 2 || Math.abs(o.z - p.z) > len + 2 || !targetable(world, o, p.team)) continue;
            const r = rayMan(p.x, p.y, p.z, ux, uy, uz, o, end, W.kind === 'lob' ? 0.3 : 0.08);
            if (r) { end = r.t; man = o; head = r.head; }
          }
          for (const v of world.vehs) {
            if (!v.alive || v.team === p.team) continue;
            const t = rayVeh(p.x, p.y, p.z, ux, uy, uz, v, end);
            if (t >= 0 && t < end && !(man && man.veh === v.i)) { end = t; veh = v; man = null; }
          }
        }
        p.x += ux * end; p.y += uy * end; p.z += uz * end;
        const gy = ground(p.x, p.z), landed = p.y <= gy;
        if (!(man || veh || box || landed)) continue;
        if (landed) p.y = gy;
        if (W.kind === 'lob') {
          if (W.fuseS && !(veh && !W.smoke)) { p.rest = true; p.fuse = man ? W.fuseS * 0.5 : W.fuseS; p.x -= ux * 0.2; p.z -= uz * 0.2; p.y = Math.max(p.y, gy + 0.15); p.vy = 0; this.ev('thunk', { p }); return true; }
          return boom(p.x - ux * 0.25, p.y - uy * 0.25 + 0.1, p.z - uz * 0.25);
        }
        if (man) {
          const dmg = Math.round(p.dmg * (head ? W.head : 1)); this.stats.hits++;
          this.ev('hit', { s: man.i, x: p.x, y: p.y, z: p.z, w: p.w, dmg, head, heavy: dmg > 60, kill: dmg >= man.hp });
          this.cmd(OP.HIT, man.i, man.life, p.w, dmg, head ? HF.head : 0);
        } else if (veh) {
          this.ev('vhit', { v: veh.i, x: p.x, y: p.y, z: p.z, w: p.w });
          this.cmd(OP.VHIT, veh.i, 0, p.w, W.veh);
        } else {
          this.ev('impact', { p, w: p.w, x: p.x, y: p.y, z: p.z, mat: box ? (box.mat ?? (box.rock ? 7 : 0)) : -1, nx: -ux, ny: -uy, nz: -uz });
          if (box && box.id !== undefined && isFinite(box.hp) && (W.wall >= 10 || box.hp <= 80)) this.cmd(OP.SMASH, box.id, 0, p.w);
        }
        return false;
      }
      return p.t < 6;
    });
  }

  findContext() {
    const me = this.me; let best = null, bd = 1e9;
    for (const o of this.world.men) {
      if (o.team !== me.team || o.st !== DOWN || o === me) continue;
      const d = Math.hypot(o.x - this.x, o.z - this.z) - (o.seat ? 1 : 0);
      if (d < T.reviveRangeM && d < bd && Math.abs(o.y - this.y) < 2.5) { bd = d; best = { kind: 'revive', i: o.i }; }
    }
    if (best) return best;
    for (const v of this.world.vehs) {
      if (!v.alive || v.team !== me.team || (v.driver >= 0 && this.world.men[v.driver].seat)) continue;
      const d = Math.hypot(v.x - this.x, v.z - this.z) - VEHICLES[v.type].radius;
      if (d < T.interactRangeM - 1.5 && d < bd && Math.abs(v.y - this.y) < 4) { bd = d; best = { kind: 'veh', i: v.i }; }
    }
    return best;
  }

  // ------------------------------------------------------------ orders
  viewRay() { return this.g.camRay ? this.g.camRay() : { o: this.eyePos(), d: this.aimDir() }; }
  groundAim(maxD = 250) {
    const { o, d } = this.viewRay();
    let t = this.world.world.ray(o[0], o[1], o[2], d[0], d[1], d[2], maxD, this.me ? this.me.team : -1);
    // from a mount the crosshair rests on soldiers and engines too
    if (this.veh >= 0 && this.me) {
      const team = this.me.team;
      for (const s of this.world.men) {
        if (s.team === team || s.st !== ALIVE || !targetable(this.world, s, team)) continue;
        const along = (s.x - o[0]) * d[0] + (s.y + 1 - o[1]) * d[1] + (s.z - o[2]) * d[2]; if (along < 3 || along > t + 2) continue;
        const r = rayMan(o[0], o[1], o[2], d[0], d[1], d[2], s, t, 0.3); if (r) t = r.t;
      }
      for (const v of this.world.vehs) if (v.alive && v.team !== team) { const r = rayVeh(o[0], o[1], o[2], d[0], d[1], d[2], v, t); if (r >= 0 && r < t) t = r; }
    }
    return { x: o[0] + d[0] * t, y: o[1] + d[1] * t, z: o[2] + d[2] * t, hit: t < maxD, t };
  }
  order() {
    const me = this.me, { o, d } = this.viewRay();
    // an enemy under the crosshair gets marked
    let best = null, bs = 0.996;
    for (const s of this.world.men) {
      if (s.team === me.team || s.st !== ALIVE) continue;
      const dx = s.x - o[0], dy = s.y + 1.2 - o[1], dz = s.z - o[2], L = Math.hypot(dx, dy, dz); if (L > 160) continue;
      const c = (dx * d[0] + dy * d[1] + dz * d[2]) / L + (L < 20 ? 0.01 : 0);
      if (c > bs && this.world.world.sees(o[0], o[1], o[2], s.x, s.y + 1.4, s.z, me.team)) { bs = c; best = s; }
    }
    // otherwise the banner nearest the crosshair
    let bi = -1, ba = 0.2; const yaw = yawTo(d[0], d[2]);
    POINTS.forEach((P, i) => { const a = Math.abs(wrap(yawTo(P.x - o[0], P.z - o[2]) - yaw)); const inside = Math.hypot(P.x - this.x, P.z - this.z) < P.r; const sc = inside ? 0.12 : a; if (sc < ba) { ba = sc; bi = i; } });
    if (best && (bs > 0.9985 || bi < 0)) { this.cmd(OP.SPOT, best.i); this.ev('spotted', { s: best.i }); return; }
    if (bi < 0) { const g = this.groundAim(300); let bd = 45; POINTS.forEach((P, i) => { const dd = Math.hypot(P.x - g.x, P.z - g.z); if (dd < bd) { bd = dd; bi = i; } }); }
    if (bi < 0) return this.refuse('Look at a banner to order your squad, or at a foe to mark them');
    this.cmd(OP.ORDER, bi); this.stats.orders++;
  }
  callBarrage() {
    const q = this.world.squads[this.me.squad];
    if (q.renown < T.renownMax) return this.refuse(`Barrage needs ${T.renownMax} renown (${Math.floor(q.renown)})`);
    let g = this.groundAim(T.barrageRangeM + 20);
    let dx = g.x - this.x, dz = g.z - this.z, d = Math.hypot(dx, dz);
    if (!g.hit || d > T.barrageRangeM) { const k = Math.min(d, T.barrageRangeM * 0.75) / (d || 1); g = { x: this.x + dx * k, z: this.z + dz * k }; }
    if (d < 15) { g = { x: this.x + fx(this.yaw) * 25, z: this.z + fz(this.yaw) * 25 }; }
    g.x = clamp(g.x, -BX, BX); g.z = clamp(g.z, -BZ, BZ);
    if (BASES.some(b => Math.hypot(b.x - g.x, b.z - g.z) < 40)) return this.refuse('Too close to a home camp');
    this.cmd(OP.BARRAGE, g.x, g.z); this.ev('called');
  }

  // ------------------------------------------------------------ driving
  drive(dt, inp) {
    const v = this.v, V = VEHICLES[v.type], P = inp.pressed, w = this.world.world;
    this.fireCd -= dt; this.fire2Cd -= dt; this.ctx = { kind: 'exit' }; this.guard = false; this.sprinting = false;
    if (P.has('use')) { this.push(); this.cmd(OP.EXIT); this.sync(); return; }
    const zoom = inp.aim && V.id !== 'skywing' && V.id !== 'horse';
    this.ads += ((zoom ? 1 : 0) - this.ads) * damp(10, dt); this.zoomK = 1 + this.ads * 0.8;
    if (V.air) {
      // W/S throttle, A/D strafe-turn, Space climb, C descend. The nose follows the view.
      const err = wrap(this.yaw - v.yaw);
      const turn = clamp(err * 3, -V.turn * 1.3, V.turn * 1.3) - inp.mx * 0.9;
      v.yaw = wrap(v.yaw + turn * dt);
      if (inp.mx) this.yaw = wrap(this.yaw - inp.mx * 0.9 * dt);
      const target = inp.mz > 0.1 ? V.speed * (inp.sprint ? 1.35 : 1) * inp.mz : inp.mz < -0.1 ? 0 : V.speed * 0.45;
      const parked = v.y <= Math.max(ground(v.x, v.z), WATER) + 0.05 && !inp.jump && inp.mz <= 0.1;
      v.speed = approach(v.speed, parked ? 0 : target, V.accel * 1.4 * dt);
      // looking down to strafe only eases the kite lower; a steep look dives
      const nose = this.pitch + 0.1, sink = nose < 0 ? Math.min(0, nose * 0.25 + Math.min(0, nose + 0.55) * 1.2) : nose;
      let climb = Math.sin(sink) * Math.max(v.speed, 8) * 0.9 + (inp.jump ? 9 : 0) - (inp.crouch ? 9 : 0);
      const gy = Math.max(ground(v.x, v.z), WATER);
      if (v.y - gy < 6 && v.speed > 6 && !inp.crouch) climb = Math.max(climb, 5);
      if (v.y > V.ceiling) climb = Math.min(climb, 0);
      v.vy += (climb - v.vy) * damp(4, dt);
      v.x += fx(v.yaw) * v.speed * dt; v.z += fz(v.yaw) * v.speed * dt; v.y = Math.max(gy, v.y + v.vy * dt);
      if (Math.abs(v.x) > BX || Math.abs(v.z) > BZ) { v.x = clamp(v.x, -BX, BX); v.z = clamp(v.z, -BZ, BZ); this.yaw = turnTo(this.yaw, yawTo(-v.x, -v.z), 1.5 * dt); }
      // skim over rooftops rather than crash
      const b = w.blocked(v.x, v.y, v.z, 1.5, 2, 0);
      if (b) v.y += Math.min(b.y1 - v.y + 0.1, 14 * dt);
      v.pitch += (clamp(v.vy * 0.035, -0.4, 0.4) - v.pitch) * damp(5, dt);
      v.roll += (clamp(turn * 0.3, -0.6, 0.6) - v.roll) * damp(4, dt);
      v.tyaw = v.yaw;
    } else {
      const horse = V.id === 'horse';
      let thr = inp.mz, steer = -inp.mx;
      v.spurT = (v.spurT || 0) - dt; if (v.spurT > 0) thr = 1;
      const top = V.speed * (v.spurT > 0 ? 1.35 : horse && inp.sprint ? 1.15 : 1) * (v.y < WATER - 0.4 ? 0.6 : 1);
      if (horse && inp.steerView && thr > 0.1 && Math.abs(steer) < 0.1) steer = clamp(wrap(this.yaw - v.yaw) * 2, -1, 1);
      const target = thr > 0 ? thr * top : thr * V.rev;
      const acc = (Math.sign(target - v.speed) !== Math.sign(v.speed) && v.speed !== 0) ? V.accel * 2.2 : V.accel * (horse ? 1.3 : 1.2);
      v.speed = approach(v.speed, target, acc * dt);
      const grip = horse ? clamp(Math.abs(v.speed) / 4, 0.35, 1) * (1 - 0.35 * clamp(sp01(v.speed, V), 0, 1)) : 1;
      const tr = steer * V.turn * grip * (v.speed < -0.5 && !horse ? -1 : 1) * dt;
      v.yaw = wrap(v.yaw + tr);
      if (!V.turret || Math.abs(tr) > 0) this.yaw = wrap(this.yaw + tr * (V.turret ? 0.5 : 1));
      const before = v.speed;
      const hit = driveGround(w, v, V, dt);
      if (hit && Math.abs(before) > 8 && Math.abs(v.speed) < Math.abs(before) * 0.8) this.ev('bump');
      if (V.turret) v.tyaw = wrap(turnTo(v.tyaw, this.yaw, 2.6 * dt)); else v.tyaw = v.yaw;
    }
    this.x = v.x; this.y = v.y; this.z = v.z; this.vx = fx(v.yaw) * v.speed; this.vz = fz(v.yaw) * v.speed;
    this.push();

    // weapons
    const W1 = WEAPONS[V.w[0]], W2 = V.w[1] !== undefined ? WEAPONS[V.w[1]] : null;
    const trig = inp.fire || P.has('fire');
    this.aimPt = null;
    if (V.id === 'mangonel' || V.id === 'ram') {
      const g = this.groundAim(260); let dx = g.x - v.x, dz = g.z - v.z, d = Math.hypot(dx, dz) || 1;
      if (V.id === 'mangonel') {
        // range follows pitch: look higher to throw further
        const r = clamp(lerp(25, W1.rangeM, (this.pitch + 0.6) / 0.9), 25, W1.rangeM);
        const tx = clamp(v.x + fx(this.yaw) * r, -BX, BX), tz = clamp(v.z + fz(this.yaw) * r, -BZ, BZ);
        this.aimPt = { x: tx, y: ground(tx, tz), z: tz, r: W1.radiusM };
        if (Math.abs(inp.mx) < 0.1 && trig) v.yaw = wrap(turnTo(v.yaw, this.yaw, 3 * dt));
      } else {
        if (d < 8) { g.x = v.x + dx / d * 8; g.z = v.z + dz / d * 8; }
        this.aimPt = g;
      }
    }
    if (trig && this.fireCd <= 0) {
      if (V.id === 'horse') {
        this.fireCd = W1.recS; this.stats.swings++; this.ev('vfire', { w: W1.idx });
        const save = this.yaw; let n = 0;
        // the lance reaches along the view, within reason
        this.yaw = v.yaw + clamp(wrap(save - v.yaw), -1.3, 1.3);
        const ux = fx(this.yaw), uz = fz(this.yaw);
        for (const o of this.world.men) {
          if (n >= 2 || !targetable(this.world, o, this.me.team)) continue;
          const dx = o.x - v.x, dz = o.z - v.z, d = Math.hypot(dx, dz);
          if (d < W1.reachM + Math.max(0, v.speed) * 0.12 && Math.abs(o.y - v.y) < 3 && (d < 1.5 || (dx * ux + dz * uz) / d > 0.45)) { this.dealMelee(o, W1, 1); n++; }
        }
        this.yaw = save;
      } else if (V.id === 'ram') {
        this.fireCd = W1.gapS;
        const g = this.aimPt, ox = v.x + fx(v.tyaw) * 2.6, oy = v.y + 4.5, oz = v.z + fz(v.tyaw) * 2.6;
        let d = Math.hypot(g.x - ox, g.z - oz); const L = lob(Math.max(d, 4), g.y - oy, W1.speed, W1.drop);
        // fire along the turret even while it is still turning
        this.launch(W1.idx, ox, oy, oz, fx(v.tyaw) * L.h, L.v, fz(v.tyaw) * L.h);
        this.stats.shots++; this.ev('vfire', { w: W1.idx });
      } else if (V.id === 'mangonel') {
        this.fireCd = W1.gapS; v.yaw = this.yaw;
        const g = this.aimPt, oy = v.y + 4.5, dx = g.x - v.x, dz = g.z - v.z, d = Math.hypot(dx, dz) || 1, L = lobTimed(d, g.y - oy, lobTime(W1, d), W1.drop);
        this.launch(W1.idx, v.x, oy, v.z, dx / d * L.h, L.v, dz / d * L.h);
        this.stats.shots++; this.ev('vfire', { w: W1.idx });
      } else if (V.air) {
        this.fireCd = W1.gapS;
        const g = this.groundAim(200), ox = v.x + fx(v.yaw) * 3, oy = v.y + 0.9, oz = v.z + fz(v.yaw) * 3;
        // bend toward a target near the crosshair
        let tx = g.x, ty = g.y, tz = g.z; const { o, d } = this.viewRay(); let bc = 0.995;
        for (const s of this.world.men) { if (!targetable(this.world, s, this.me.team)) continue; const ax = s.x - o[0], ay = s.y + 1 - o[1], az = s.z - o[2], L = Math.hypot(ax, ay, az); const c = (ax * d[0] + ay * d[1] + az * d[2]) / L; if (L < 140 && c > bc) { bc = c; tx = s.x; ty = s.y + 1; tz = s.z; } }
        for (const e of this.world.vehs) { if (!e.alive || e.team === this.me.team) continue; const ax = e.x - o[0], ay = e.y + 1.2 - o[1], az = e.z - o[2], L = Math.hypot(ax, ay, az); const c = (ax * d[0] + ay * d[1] + az * d[2]) / L; if (L < 160 && c > bc - 0.004) { bc = c; tx = e.x; ty = e.y + 1.2; tz = e.z; } }
        let dx = tx - ox, dy = ty - oy, dz = tz - oz; const L = Math.hypot(dx, dy, dz) || 1, r = this.g.rand, s = 0.012;
        const t = L / W1.speed; dy += 0.5 * W1.drop * t * t;
        this.launch(W1.idx, ox, oy, oz, (dx / L + (r() - 0.5) * s) * W1.speed, (dy / L + (r() - 0.5) * s) * W1.speed, (dz / L + (r() - 0.5) * s) * W1.speed);
        this.stats.shots++; this.ev('vfire', { w: W1.idx });
      }
    } else if (P.has('fire') && this.fireCd > 0.3 && !W1.auto) this.ev('refuse');
    if (V.air) {
      // firebombs are hurled at the crosshair, within reach
      const g = this.groundAim(160); let dx = g.x - v.x, dz = g.z - v.z, d = Math.hypot(dx, dz) || 1;
      const reach = clamp(d, T.skyBombMinM, T.skyBombMaxM);
      if (reach !== d) { dx *= reach / d; dz *= reach / d; d = reach; g.y = ground(v.x + dx, v.z + dz); }
      const tx = v.x + dx, tz = v.z + dz; this.aimPt = { x: tx, y: g.y, z: tz, r: W2.radiusM };
      if ((inp.aim || P.has('aim') || P.has('throw') || P.has('gadget')) && this.fire2Cd <= 0) {
        this.fire2Cd = W2.gapS; const fall = clamp(0.5 + d / 60, 0.7, 1.4), L = lobTimed(d, g.y - v.y, fall, W2.drop);
        this.launch(W2.idx, v.x, v.y, v.z, dx / d * L.h, L.v, dz / d * L.h); this.ev('vfire', { w: W2.idx, alt: true });
      }
    }
    if (V.id === 'horse' && (P.has('aim') || P.has('gadget')) && this.fire2Cd <= 0) { // spur
      this.fire2Cd = 6; v.spurT = 2; v.speed = Math.max(v.speed, V.speed); this.ev('spur');
    }
  }
}
const sp01 = (s, V) => Math.abs(s) / V.speed;
