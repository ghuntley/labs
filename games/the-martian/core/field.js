// On foot: walking, hopping, and the chain of tasks in a field beat.
import { T, FEEL } from './tuning.js';
import { Sim } from './sim.js';
import { clamp, damp, wrapAngle, lerp } from './util.js';
import { pushOut, blocked, isRemote } from './world.js';

export const VERB = { look: 'Inspect', work: 'Work', sweep: 'Sweep', dig: 'Dig', fix: 'Repair', plant: 'Tend', cut: 'Cut', go: 'Go', haul: 'Carry', find: 'Collect', brace: 'Brace', talk: 'Talk' };

export class Field extends Sim {
  constructor(beat, scene, o = {}) {
    super(beat, o);
    this.S = scene; this.indoor = !!scene.indoor;
    const a = scene.anchors[beat.start] || scene.anchors[scene.spawn];
    this.p = { x: a.x, y: scene.ground(a.x, a.z), z: a.z, vx: 0, vy: 0, vz: 0, yaw: 0, ground: true, air: 0, coyote: 0, jumpBuf: 0, actBuf: 0, cut: false, speed: 0, stride: 0 };
    this.reach = this.indoor ? T.indoorReachM : T.reachM;
    this.i = -1; this.work = 0; this.carry = false; this.latched = false; this.mercy = 0;
    this.gust = beat.storm ? { t: 2.5, phase: 'calm', dir: -Math.PI / 2 } : null;
    this.next();
    const g = this.target();
    if (g) this.p.yaw = Math.atan2(g.x - this.p.x, g.z - this.p.z);
    // budget: never less than a generous walk of the whole chain
    this.o2Max = beat.o2 ? Math.max(beat.o2 * T.o2Scale, this.estimate() * 1.8) * this.D.o2 : 0;
    this.o2 = this.o2Max; this.warned = false;
    if (this.quick && this.o2Max) this.o2 = this.o2Max = 999;
    this.total = beat.items.length;
  }
  get item() { return this.beat.items[this.i]; }
  get topSpeed() {
    if (this.beat.hurt) return T.hurtMps;
    if (this.carry) return this.indoor ? T.indoorWalkMps : T.carryMps + 0.6;
    return this.indoor ? T.indoorRunMps : T.runMps;
  }
  estimate() {
    let d = 0, w = 0, cur = this.p;
    const sp = this.beat.hurt ? T.hurtMps : this.indoor ? T.indoorWalkMps : T.walkMps * 1.4;
    this.beat.items.forEach((it, i) => {
      const a = this.S.anchors[it.at]; if (!a) return;
      if (!isRemote(this.beat, i)) { d += Math.hypot(a.x - cur.x, a.z - cur.z); cur = a; }
      if (it.to) { const b = this.S.anchors[it.to]; d += Math.hypot(a.x - b.x, a.z - b.z) * (it.n * 2 - 1); cur = b; }
      if (it.verb === 'find') d += it.n * T.findSpreadM;
      w += (T.workS[it.verb] || 0) * it.n * (it.to ? 2 : 1) + 3;
    });
    return d / sp + w;
  }
  next() {
    this.i++; this.work = 0; this.carry = false; this.count = 0; this.latched = false; this.drops = null; this.since = 0;
    this.progress = this.i / this.beat.items.length;
    if (this.i >= this.beat.items.length) { this.i = this.beat.items.length - 1; this.win(); return; }
    const it = this.item, a = this.S.anchors[it.at];
    this.remote = isRemote(this.beat, this.i);
    if (it.verb === 'find') {
      this.drops = [];
      const spread = this.indoor ? 2.2 : it.n === 1 ? 0 : T.findSpreadM;
      for (let k = 0, tries = 0; k < it.n && tries < 200; tries++) {
        const ang = (k / it.n) * Math.PI * 2 + this.R() * 1.2, r = spread * (0.5 + this.R() * 0.6);
        const x = (it.n === 1 ? a.x : a.x + Math.cos(ang) * r), z = (it.n === 1 ? a.z : a.z + Math.sin(ang) * r);
        if (tries < 150 && (blocked(x, z, 0.5, this.S.shapes) || this.drops.some((d) => Math.hypot(d.x - x, d.z - z) < 1.5))) continue;
        this.drops.push({ x, z, got: false }); k++;
      }
    }
    this.emit('task', { i: this.i, item: it });
  }
  target() {
    const it = this.item; if (!it) return null;
    if (this.drops) {
      let best = null, bd = 1e9;
      for (const d of this.drops) if (!d.got) { const q = Math.hypot(d.x - this.p.x, d.z - this.p.z); if (q < bd) { bd = q; best = d; } }
      return best && { x: best.x, z: best.z, lx: best.x, lz: best.z, drop: best };
    }
    const a = this.S.anchors[this.carry ? it.to : it.at];
    if (this.remote) return { x: this.p.x, z: this.p.z, lx: a.lx, lz: a.lz, remote: true, tall: a.tall };
    return a;
  }
  get dist() { const g = this.target(); return g ? Math.hypot(g.x - this.p.x, g.z - this.p.z) : 0; }
  get near() { return this.dist <= this.reach + (this.work > 0 ? T.reachGraceM : 0); }
  get need() { const it = this.item; const w = T.workS[it.verb] || 0; return (this.beat.onearm ? w * 1.5 : w) * (this.quick ? 0.1 : 1); }
  get prompt() {
    const it = this.item; if (this.over) return '';
    if (this.gust && this.gust.phase !== 'calm') return 'Brace';
    if (!this.near || it.verb === 'go' || it.verb === 'find') return '';
    if (it.verb === 'haul') return this.carry ? 'Set down' : 'Pick up';
    return this.remote ? 'Look' : VERB[it.verb];
  }
  complete() {
    const it = this.item, a = this.S.anchors[it.at];
    this.emit('taskDone', { i: this.i, item: it, x: this.p.x, z: this.p.z, at: a, remote: this.remote });
    this.next();
  }
  aid() { if (this.o2Max) this.o2 = Math.min(this.o2Max, this.o2 + T.aidO2S); }
  clearInput() { this.p.jumpBuf = 0; this.p.actBuf = 0; this.latched = false; }

  step(dt, I) {
    if (this.over) { this.coast(dt); return; }
    this.t += dt; this.since += dt; this.mercy -= dt;
    const p = this.p, it = this.item;
    if (I.actP) p.actBuf = FEEL.buffer ? T.actBufferMs / 1000 : dt;
    else p.actBuf -= dt;

    // ---- storm gusts
    let push = 0, bracing = false;
    if (this.gust) {
      const g = this.gust; g.t -= dt;
      if (this.o.toggle && I.actP && g.phase !== 'calm') g.held = true;
      bracing = (I.act || !!g.held) && g.phase !== 'calm';
      if (g.t <= 0) {
        if (g.phase === 'calm') { g.phase = 'warn'; g.t = T.gustWarnS; this.emit('gustWarn'); }
        else if (g.phase === 'warn') { g.phase = 'blow'; g.t = T.gustS; g.hit = false; this.emit('gust'); }
        else { g.phase = 'calm'; g.held = false; g.t = T.gustEveryS * (0.8 + this.R() * 0.5); if (!g.hit) { this.bonus += 5; this.emit('braced'); } }
      }
      if (g.phase === 'blow' && !bracing) {
        push = T.gustPushMps * this.D.push;
        if (!g.hit && g.t < T.gustS * 0.6 && this.mercy <= 0) {
          g.hit = true; this.mercy = FEEL.mercy ? T.mercyS : 0; this.misses++;
          if (this.o2Max) this.o2 -= T.gustCostS;
          this.emit('knocked');
        }
      }
      if (g.phase !== 'calm') p.actBuf = 0;
    }
    this.bracing = bracing;

    // ---- interaction
    const near = this.near;
    let working = false;
    if (it.verb === 'go') { if (near) { this.complete(); return this.move(dt, I, push, false); } }
    else if (it.verb === 'find') {
      for (const d of this.drops) if (!d.got && Math.hypot(d.x - p.x, d.z - p.z) < (this.indoor ? 1.1 : T.pickupM)) {
        d.got = true; this.count++; this.emit('pickup', { x: d.x, z: d.z, n: this.count, of: it.n });
      }
      if (this.count >= it.n) { this.complete(); return this.move(dt, I, push, false); }
    } else if (near && !bracing) {
      const need = this.need;
      if (need <= 0) {
        if (p.actBuf > 0 || (I.act && this.since > 0.4 && this.o.autoAct)) { p.actBuf = 0; this.face(); this.complete(); return this.move(dt, I, push, false); }
      } else {
        if (p.actBuf > 0) { this.latched = this.o.toggle ? !this.latched : true; p.actBuf = 0; if (this.latched) this.emit('workStart', { verb: it.verb }); }
        const moving = Math.hypot(I.mx, I.my) > 0.5;
        if (!this.o.toggle && !I.act) this.latched = this.latched && this.o.tapWork && !moving;
        if (this.o.toggle && moving && this.work > 0.1) this.latched = false;
        if (I.act && !this.o.toggle) this.latched = true;
        if (this.latched) {
          working = true; this.work += dt / need; this.face(dt);
          if (this.work >= 1) {
            this.work = 0; this.latched = false;
            if (it.verb === 'haul') {
              if (!this.carry) { this.carry = true; this.emit('lift', { item: it }); }
              else { this.carry = false; this.count++; this.emit('drop', { item: it, n: this.count, of: it.n }); if (this.count >= it.n) this.complete(); }
            } else this.complete();
          }
        }
      }
    } else this.latched = false;
    if (!working && this.work > 0) this.work = Math.max(0, this.work - T.workDecayPerS * dt);
    this.working = working;
    if (this.over) return;

    this.move(dt, I, push, working || bracing);

    if (this.o2Max) {
      this.o2 -= dt * (working ? 1.3 : p.speed > T.walkMps * 1.3 ? 1.2 : 1);
      if (!this.warned && this.o2 < this.o2Max * T.o2WarnFrac) { this.warned = true; this.emit('lowO2'); }
      if (this.o2 <= 0) { this.o2 = 0; this.lose(this.indoor ? 'You ran out of breathable air.' : this.beat.hurt ? 'The oxygen mix in your suit overwhelmed you.' : 'Your suit ran out of air.'); }
    }
    const sub = it.n > 1 || it.to ? (this.count + (this.carry ? 0.5 : 0)) / it.n : this.work;
    this.progress = clamp((this.i + sub * 0.9) / this.total, 0, 1);
  }
  face(dt) {
    const g = this.target(); if (!g) return;
    const dx = g.lx - this.p.x, dz = g.lz - this.p.z;
    if (Math.hypot(dx, dz) < 0.05) return;
    const want = Math.atan2(dx, dz);
    this.p.yaw = dt ? this.p.yaw + wrapAngle(want - this.p.yaw) * damp(12, dt) : want;
  }
  coast(dt) { this.move(dt, { mx: 0, my: 0 }, 0, true); }
  move(dt, I, push, hold) {
    const p = this.p, S = this.S;
    let mx = hold ? 0 : I.mx, mz = hold ? 0 : I.my;
    const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
    if (I.yaw != null) { // camera-relative: my forward, mx right
      const s = Math.sin(I.yaw), c = Math.cos(I.yaw), f = mz, r = mx;
      mx = s * f - c * r; mz = c * f + s * r;
    }
    const walk = this.indoor ? T.indoorWalkMps : T.walkMps;
    let top = this.topSpeed;
    if (!I.run && !this.beat.hurt && !this.carry) top = Math.min(top, walk);
    if (this.quick) top *= 4;
    const tvx = mx * top, tvz = mz * top;
    const cur = Math.hypot(p.vx, p.vz), want = Math.hypot(tvx, tvz);
    const turning = tvx * p.vx + tvz * p.vz < 0;
    let rate = (Math.max(this.topSpeed, cur, 1) / (want > cur ? T.accelS : T.stopS)) * (turning ? T.turnBoost : 1);
    if (!p.ground) rate = want > 0 ? rate * T.airControl : 0;
    const dvx = tvx - p.vx, dvz = tvz - p.vz, dl = Math.hypot(dvx, dvz), st = rate * dt;
    if (dl <= st) { p.vx = tvx; p.vz = tvz; } else { p.vx += (dvx / dl) * st; p.vz += (dvz / dl) * st; }

    // hop
    const g = (2 * T.hopHeightM) / (T.hopRiseS * T.hopRiseS), v0 = (2 * T.hopHeightM) / T.hopRiseS;
    if (I.altP && !this.indoor && !hold && !this.beat.hurt) p.jumpBuf = FEEL.buffer ? T.jumpBufferMs / 1000 : dt * 0.5;
    else p.jumpBuf -= dt;
    if (p.ground) p.coyote = FEEL.coyote ? T.coyoteMs / 1000 : dt * 0.5; else p.coyote -= dt;
    if (p.jumpBuf > 0 && p.coyote > 0) { p.vy = v0; p.ground = false; p.coyote = 0; p.jumpBuf = 0; p.cut = false; p.air = 0; this.emit('hop'); }
    if (!p.ground) {
      if (!I.alt && !p.cut && p.vy > 0 && p.air > 0.08) { p.vy *= T.hopCut; p.cut = true; }
      p.vy = Math.max(-T.maxFallMps, p.vy - g * (p.vy < 0 ? T.fallGravityMul : 1) * dt); p.air += dt;
    }

    const ox = p.x, oz = p.z;
    p.x += p.vx * dt + (push ? Math.sin(this.gust.dir) * push * dt : 0);
    p.z += p.vz * dt + (push ? Math.cos(this.gust.dir) * push * dt : 0);
    const hit = pushOut(p, T.bodyRadiusM, S.shapes);
    if (hit) { pushOut(p, T.bodyRadiusM, S.shapes); const d = p.vx * hit.nx + p.vz * hit.nz; if (d < 0) { p.vx -= d * hit.nx; p.vz -= d * hit.nz; } }
    const B = S.bound, bx = p.x - B.x, bz = p.z - B.z, bd = Math.hypot(bx, bz);
    if (bd > B.r) { p.x = B.x + (bx / bd) * B.r; p.z = B.z + (bz / bd) * B.r; }
    const gy = S.ground(p.x, p.z);
    if (p.ground) { if (gy < p.y - 0.6) { p.ground = false; p.vy = 0; p.cut = true; p.air = 0; } else p.y = gy; }
    else {
      p.y += p.vy * dt;
      if (p.y <= gy && p.vy <= 0) { this.emit('land', { v: -p.vy }); p.y = gy; p.vy = 0; p.ground = true; }
    }
    const moved = Math.hypot(p.x - ox, p.z - oz);
    p.speed = lerp(p.speed, moved / dt, damp(20, dt));
    if (p.ground && !push) { p.stride += moved; const sl = p.speed > 3.5 ? 1.5 : 0.95; if (p.stride > sl) { p.stride = 0; p.foot = !p.foot; this.emit('step', { x: p.x, z: p.z, yaw: p.yaw, foot: p.foot }); } }
    if (want > 0.1) p.yaw += wrapAngle(Math.atan2(tvx, tvz) - p.yaw) * damp(T.turnPerS, dt);
  }
}
