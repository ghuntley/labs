// The body each player drives. Fixed-step, deterministic, no DOM.
import { T, F, ROLES, TOTEMS, jumpV } from './tuning.js';
import { makeBody, moveBody, walk, getU, getV, setUV, setGravity, unstick, fall } from './physics.js';
import { UX, UY, RX, RY, toU, toV, wX, wY, clamp, approach } from './util.js';

export const noInput = () => ({ x: 0, y: 0, jump: false, jumpP: false, strike: false, strikeP: false, dashP: false, skillP: false, totemP: false, useP: false, use: false, callP: false });

export class Hero {
  constructor(role = 0, o = {}) {
    this.role = role; this.R = ROLES[role];
    this.totem = TOTEMS[o.totem || 0] || TOTEMS[0];
    this.maxHp = Math.round(this.R.hp * (o.hpMul || 1));
    this.hp = this.maxHp;
    this.b = makeBody(0, 0);
    this.face = 1;
    this.t = 0;
    this.out = []; // events for the owner
    this.reset();
    this.cd = { dash: 0, skill: 0, totem: 0, call: 0 };
    this.stats = { jumps: 0, dashes: 0, strikes: 0, dodges: 0, hurt: 0 };
    this.god = false; this.dmgMul = 1;
  }
  reset() {
    this.st = 'move'; this.stT = 0;
    this.coyote = 0; this.jumpBuf = 0; this.buf = null; this.bufT = 0; this.totemBuf = 0;
    this.air = T.airJumps; this.airDash = true; this.jumping = false; this.cut = false;
    this.combo = 0; this.comboT = 0; this.inv = 0; this.sinceHurt = 9; this.sinceDash = 9;
    this.guise = 0; this.channel = -1; this.safe = null; this.lastStand = true; this.frozen = false;
  }
  place(x, y, g = 0) {
    const b = this.b;
    b.g = g; b.x = x + UX[g] * b.hh; b.y = y + UY[g] * b.hh; b.vx = b.vy = 0; b.ground = false;
    this.st = 'move'; this.stT = 0; this.jumpBuf = 0; this.buf = null; this.channel = -1; this.jumping = false;
    this.safe = { x, y, g };
  }
  get x() { return this.b.x; }
  get y() { return this.b.y; }
  get fx() { return this.b.x - UX[this.b.g] * this.b.hh; }
  get fy() { return this.b.y - UY[this.b.g] * this.b.hh; }
  emit(type, o = {}) { this.out.push({ type, x: this.b.x, y: this.b.y, g: this.b.g, face: this.face, ...o }); }
  set(st) { this.st = st; this.stT = 0; }
  clearInput() { this.jumpBuf = 0; this.buf = null; this.bufT = 0; this.totemBuf = 0; }

  turnTo(S, g) {
    if (g === this.b.g) return;
    // keep facing continuous enough: carry a little momentum into the fall
    setGravity(S, this.b, g);
    this.b.vx *= 0.3; this.b.vy *= 0.3;
    this.air = T.airJumps; this.airDash = true; this.jumping = false; this.coyote = 0;
    if (this.st === 'dash' || this.st === 'strike') this.set('move');
    this.channel = -1;
  }

  hurt(dmg, fromX, fromY, cause) {
    if (this.st === 'dead' || this.hp <= 0) return false;
    if (this.st === 'dash' || this.sinceDash < T.perfectDodgeS + T.dashS) {
      if (F.perfectDodge && this.sinceDash < T.perfectDodgeS + 0.1 && !this.dodged) {
        this.dodged = true; this.stats.dodges++;
        this.cd.dash = 0; this.cd.skill = Math.max(0, this.cd.skill - 2);
        this.emit('perfect', { cause });
        return false;
      }
      if (this.sinceDash < T.dashIFramesS) return false;
    }
    if (this.inv > 0 || this.god) return false;
    dmg = Math.round(dmg * this.dmgMul);
    // a single blow cannot drop you from above 30%
    if (F.lastStand && this.lastStand && dmg >= this.hp && this.hp > this.maxHp * 0.3) { dmg = this.hp - 1; this.lastStand = false; }
    this.hp = Math.max(0, this.hp - dmg);
    this.inv = T.mercyS; this.sinceHurt = 0; this.stats.hurt += dmg;
    this.channel = -1; this.guise = 0;
    const g = this.b.g, du = toU(g, this.b.x - fromX, this.b.y - fromY);
    const dir = du === 0 ? -this.face : Math.sign(du);
    if (this.hp <= 0) { this.set('dead'); this.clearInput(); setUV(this.b, dir * 4, 6); this.emit('down', { cause }); return true; }
    this.set('hurt'); this.combo = 0;
    setUV(this.b, dir * T.knockMps, 5);
    this.b.ground = false;
    this.emit('hurt', { dmg, cause, dir });
    return true;
  }
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }

  // env: { S, gmul, foes:[{id,x,y,...}], target(hero) }
  update(dt, I, env) {
    const b = this.b, S = env.S;
    this.t += dt; this.stT += dt;
    for (const k in this.cd) if (this.cd[k] > 0) this.cd[k] = Math.max(0, this.cd[k] - dt);
    this.inv -= dt; this.sinceHurt += dt; this.sinceDash += dt; this.comboT -= dt;
    if (this.guise > 0) { this.guise -= dt; if (this.guise <= 0) { this.guise = 0; this.emit('guiseEnd'); } }
    const gmul = env.gmul || 1, lowG = gmul < 0.5;

    if (this.st === 'dead' || this.st === 'out') {
      setUV(b, approach(getU(b), 0, 10 * dt), fall(getV(b), dt, gmul, false));
      moveBody(S, b, dt); return;
    }
    if (F.regen && this.sinceHurt > T.regenDelayS && this.hp < this.maxHp) {
      this.heal(T.regenPerS * dt);
      if (this.hp >= this.maxHp * 0.6) this.lastStand = true;
    }

    // buffers
    if (I.jumpP) this.jumpBuf = F.jumpBuffer ? T.jumpBufferMs / 1000 : dt;
    else this.jumpBuf -= dt;
    for (const [k, a] of [['dashP', 'dash'], ['strikeP', 'strike'], ['skillP', 'skill']]) if (I[k]) { this.buf = a; this.bufT = F.actionBuffer ? T.actionBufferMs / 1000 : dt; break; }
    if (this.buf && (this.bufT -= dt) < -1e-9 && !(I.dashP || I.strikeP || I.skillP)) this.buf = null;
    if (I.totemP) this.totemBuf = F.actionBuffer ? T.actionBufferMs / 1000 + T.hurtStunS : dt; else this.totemBuf -= dt;
    if (this.totemBuf > 0 && this.st !== 'hurt') { this.totemBuf = 0; this.tryTotem(); }

    const wish = Math.abs(I.x) > 0.2 ? clamp(I.x, -1, 1) : 0;
    if (b.ground) { this.coyote = F.coyote ? T.coyoteMs / 1000 : 0; this.air = T.airJumps; this.airDash = true; }
    else this.coyote -= dt;

    // state exits
    if (this.st === 'hurt' && this.stT >= T.hurtStunS) this.set('move');
    if (this.st === 'dash' && this.stT >= T.dashS) { setUV(b, this.face * T.runMps * (1 + T.dashCarry), 0); this.set('move'); }
    if (this.st === 'strike') {
      const s = T.strikes[this.combo];
      if (!this.struck && this.stT >= s.activeS * 0.5) { this.struck = true; this.land(env, s); }
      if (this.stT >= s.activeS + s.recS) { this.comboT = T.comboWindowS; this.combo = (this.combo + 1) % 3; this.set('move'); }
    }
    if (this.st === 'cast' && this.stT >= 0.28) this.set('move');

    const canAct = this.st === 'move' || (this.st === 'strike' && this.struck && this.stT >= T.strikes[this.combo].activeS + 0.06) || (this.st === 'cast' && this.stT > 0.15);
    if (this.buf && this.st !== 'hurt') {
      if (this.buf === 'dash' && this.st !== 'dash') {
        if (this.cd.dash <= 0 && (b.ground || this.airDash || lowG)) { this.buf = null; this.startDash(wish, I.y, lowG); }
        else if (this.cd.dash > this.bufT || !(b.ground || this.airDash)) { if (I.dashP) this.emit('deny', { what: 'dash' }); this.buf = null; }
      } else if (this.buf === 'strike' && canAct && (this.st !== 'strike' || this.stT >= T.strikes[this.combo].activeS + T.strikes[this.combo].recS * 0.55)) {
        this.buf = null; this.startStrike(wish, env);
      } else if (this.buf === 'skill' && canAct) {
        this.buf = null;
        if (this.cd.skill <= 0) this.startSkill(wish, env); else this.emit('deny', { what: 'skill' });
      }
    }
    if (I.strike && !I.strikeP && this.st === 'move' && env.autoRepeat) this.startStrike(wish, env);

    // jump
    if (this.jumpBuf > 0 && (this.st === 'move' || (this.st === 'strike' && this.struck) || this.st === 'cast')) {
      if (lowG) {
        this.jumpBuf = 0; this.set('move');
        setUV(b, getU(b), Math.max(getV(b), 0) * 0.3 + 7); b.ground = false; this.jumping = false;
        this.stats.jumps++; this.emit('jump', { air: true });
      } else if (b.ground || this.coyote > 0) {
        if (I.y < -0.5 && b.ground && env.canDrop?.(this)) { b.dropT = 0.25; b.ground = false; this.jumpBuf = 0; this.coyote = 0; }
        else this.doJump(1, false);
      } else if (this.air > 0 && I.jumpP) {
        // about to land: keep the press for a ground jump and save the air jump
        const v = getV(b), reach = -v * (T.jumpBufferMs / 1000);
        const landing = F.jumpBuffer && v < 0 && S.ray(this.fx, this.fy, -UX[b.g], -UY[b.g], Math.min(reach, 1.2)) < Math.min(reach, 1.2);
        if (!landing) { this.air--; this.doJump(T.airJumpMul, true); }
      }
    }
    let u = getU(b), v = getV(b);
    if (this.jumping) {
      if (v <= 0) this.jumping = false;
      else if (F.variableJump && !I.jump && !this.cut && this.t - this.jumpT >= T.minHopS) { this.cut = true; setUV(b, u, v * T.jumpCutMul); }
    }

    // integrate
    const wasGround = b.ground;
    switch (this.st) {
      case 'dash':
        setUV(b, this.du * T.dashMps, this.dv * T.dashMps);
        break;
      case 'hurt':
        setUV(b, approach(getU(b), 0, 20 * dt), fall(getV(b), dt, gmul, false));
        break;
      case 'strike': case 'cast': {
        u = approach(getU(b), 0, (b.ground ? 60 : 25) * dt);
        if (this.lungeT > 0) { this.lungeT -= dt; u = this.face * this.lungeV; }
        v = fall(getV(b), dt, gmul * (b.ground ? 1 : 0.45), false);
        if (!b.ground && v < -6) v = -6;
        setUV(b, u, v);
        break;
      }
      default:
        if (wish) this.face = Math.sign(wish);
        if (this.channel >= 0 && (wish || !b.ground && !lowG)) this.channel = -1;
        if (lowG) {
          u = approach(getU(b), wish * T.runMps, 22 * dt);
          v = getV(b) - 3.2 * dt * (gmul / T.freefallGravity);
          if (I.y) v = approach(v, I.y * 6, 20 * dt);
          setUV(b, u, clamp(v, -6, 9));
        } else walk(b, this.frozen ? 0 : wish, dt, { hold: !!I.jump && !b.ground, speed: T.runMps * (env.speedMul || 1) });
    }
    const preV = getV(b);
    b.catchOk = this.st !== 'hurt';
    moveBody(S, b, dt, true);
    if (b.ground && !wasGround) {
      this.jumping = false;
      if (preV < -4) this.emit('land', { v: -preV });
    }
    if (b.ground && this.st === 'move' && gmul > 0.5) {
      this.safeT = (this.safeT || 0) - dt;
      if (this.safeT <= 0 && env.isSafe?.(this)) { this.safe = { x: this.fx, y: this.fy, g: b.g }; this.safeT = 0.4; }
    }
  }
  doJump(mul, air) {
    const b = this.b;
    if (this.st !== 'move') this.set('move');
    setUV(b, getU(b), jumpV() * mul);
    b.ground = false; this.coyote = 0; this.jumpBuf = 0; this.jumping = true; this.cut = false; this.jumpT = this.t;
    this.channel = -1; this.stats.jumps++;
    this.emit('jump', { air });
  }
  startDash(wish, wy, lowG) {
    const b = this.b;
    if (wish) this.face = Math.sign(wish);
    this.du = this.face; this.dv = 0;
    if (lowG && Math.abs(wy) > 0.4) { this.dv = Math.sign(wy); this.du = wish ? this.face * 0.7 : 0; if (wish) this.dv *= 0.7; }
    if (!b.ground) this.airDash = false;
    this.cd.dash = T.dashCooldownS; this.sinceDash = 0; this.dodged = false; this.jumping = false; this.channel = -1; this.lungeT = 0;
    this.stats.dashes++;
    this.set('dash'); this.emit('dash');
  }
  startStrike(wish, env) {
    const b = this.b;
    if (this.st === 'strike') this.combo = (this.combo + 1) % 3;
    else if (this.comboT <= 0) this.combo = 0;
    if (wish) this.face = Math.sign(wish);
    // magnetism: turn toward and close on the nearest foe
    let best = null, bd = Infinity;
    if (F.magnet && env.foes) for (const f of env.foes) {
      const du = toU(b.g, f.x - b.x, f.y - b.y), dv = toV(b.g, f.x - b.x, f.y - b.y);
      if (Math.abs(dv) > 1.8) continue;
      const behind = du * this.face < 0;
      if (Math.abs(du) > T.magnetRangeM || (behind && (wish || Math.abs(du) > 2.5))) continue;
      const d = Math.abs(du) + (behind ? 1.5 : 0);
      if (d < bd) { bd = d; best = du; }
    }
    this.lungeT = 0.07; this.lungeV = 5;
    if (best !== null) {
      if (Math.abs(best) > 0.05) this.face = Math.sign(best);
      const gap = Math.abs(best) - T.magnetStopM;
      this.lungeV = gap > 0 ? Math.min(T.lungeMps * 1.6, gap / 0.07) : 0;
    }
    if (!b.ground && getV(b) < 2) setUV(b, getU(b), Math.max(getV(b), 2.5));
    this.struck = false; this.channel = -1; this.stats.strikes++;
    this.set('strike'); this.emit('swing', { n: this.combo });
  }
  land(env, s) {
    const b = this.b, hits = [], carry = this.lungeT > 0 ? this.lungeV * this.lungeT : 0; // the lunge is still closing
    for (const f of env.foes || []) {
      const du = toU(b.g, f.x - b.x, f.y - b.y) * this.face, dv = toV(b.g, f.x - b.x, f.y - b.y);
      const r = f.r || 0.5;
      if (du > -0.6 - r && du < s.reachM + r + carry && Math.abs(dv) < 1.5 + r * 0.5) hits.push(f);
    }
    let mul = this.R.dmg, sneak = false;
    if (this.guise > 0 && hits.length) { sneak = true; this.guise = 0; this.emit('guiseEnd'); }
    this.emit('strike', { n: this.combo, hits: hits.map(f => f.id), dmg: s.dmg * mul, push: s.push, sneak, dx: RX[b.g] * this.face, dy: RY[b.g] * this.face });
  }
  startSkill(wish, env) {
    if (wish) this.face = Math.sign(wish);
    const R = this.R, b = this.b;
    this.cd.skill = R.cd; this.channel = -1; this.lungeT = 0;
    if (R.id === 'forger') this.guise = R.skillS;
    if (R.id === 'pointman') { this.inv = Math.max(this.inv, 0.4); }
    if (R.id !== 'architect' || b.ground) this.set('cast');
    let px = b.x, py = b.y;
    if (R.id === 'architect') {
      // underfoot when airborne, otherwise a step ahead and above
      const ahead = b.ground ? 3.2 : 1.5, up = b.ground ? 2.3 : -0.05;
      px = this.fx + wX(b.g, ahead * this.face, up); py = this.fy + wY(b.g, ahead * this.face, up);
    }
    this.emit('skill', { role: this.role, px, py });
  }
  tryTotem() {
    if (this.st === 'hurt') return;
    if (this.cd.totem > 0) { this.emit('deny', { what: 'totem' }); return; }
    this.cd.totem = T.totemCooldownS * this.totem.cd;
    if (this.totem.heal) this.heal(this.totem.heal);
    this.emit('totem', { r: T.totemRadiusM * this.totem.radius, dur: T.totemRevealS * this.totem.reveal });
  }
  unstick(S) { unstick(S, this.b); }
}
