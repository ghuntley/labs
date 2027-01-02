// Fixed-step action simulation: movement, melee, Surges and foe behaviour.
import { T, F, DIFFICULTY } from './tuning.js';
import { FOES } from './data.js';
import { clamp, damp, dist, angDiff, turnTo, yawTo, rng } from './util.js';
import { confine, around } from './layout.js';

const RAD = Math.PI / 180;
export const noInput = () => ({ mx: 0, mz: 0, up: 0, held: {}, hit: {} });

export class World {
  constructor(layout, { seed = 1, diff = 1, adapt = 0 } = {}) {
    this.L = layout; this.R = rng(seed); this.diff = DIFFICULTY[diff] || DIFFICULTY[1]; this.adapt = adapt;
    this.t = 0; this.actors = []; this.shots = []; this.zones = []; this.drops = []; this.events = []; this.nid = 1;
    this.stop = 0; this.slow = 0; this.p = null; this.kills = 0; this.god = false; this.calm = false; this.scale = 1;
  }
  emit(type, o = {}) { o.type = type; this.events.push(o); return o; }
  get foes() { return this.actors.filter(a => a.team === 1 && !a.dead); }
  get allies() { return this.actors.filter(a => a.team === 0 && !a.dead && a !== this.p); }

  actor(o) {
    const a = { id: this.nid++, x: 0, y: 0, z: 0, vx: 0, vz: 0, kx: 0, kz: 0, yaw: 0, r: T.bodyRadius, hp: 100, maxHp: 100, team: 2, st: 'idle', stT: 0, cd: 1, stun: 0, root: 0, mark: 0, buff: 0, shield: 0, inv: 0, air: 0, flash: 0, anim: 'idle', animN: 0, ...o };
    this.actors.push(a); return a;
  }
  setPlayer(S, o = {}) {
    this.S = S;
    this.p = this.actor({ team: 0, hero: true, hp: S.hp, maxHp: S.hp, light: S.light, maxLight: S.light, x: this.L.start.x, z: this.L.start.z, yaw: Math.PI, cds: [0, 0, 0], combo: 0, comboT: 0, queued: null, dodgeCd: 0, dodgeT: 0, blockT: 0, tonicCd: 0, tonics: 3, wind: S.tal.wind, sinceHurt: 9, mode: 'ground', ...o });
    return this.p;
  }
  foe(kind, x, z, o = {}) {
    const D = FOES[kind] || FOES.soldier, sc = this.scale * (1 - this.adapt);
    const hp = Math.round(D.hp * sc * (o.hpMul || 1));
    return this.actor({ kind, D, ai: D.ai, team: 1, name: D.name, x, z, hp, maxHp: hp, dmg: D.dmg * T.foeDmg * (this.dscale || this.scale) * (1 - this.adapt) * (o.dmgMul || 1), r: D.r, speed: D.speed, cd: T.foeAggroDelaySec + this.R() * 1.2, orbit: this.R() < 0.5 ? 1 : -1, hover: D.ai === 'flyer' ? 1.6 : 0, ...o });
  }
  ally(x, z, o = {}) {
    const D = FOES.soldier, hp = Math.round(120 * this.scale);
    return this.actor({ kind: 'ally', D: { ...D, dmg: 8 }, ai: 'melee', team: 0, name: 'Ally', x, z, hp, maxHp: hp, dmg: 7 * this.scale, speed: 5.5, orbit: 1, cd: 0.5, ...o });
  }
  play(a, anim) { a.anim = anim; a.animN++; }
  state(a, st, anim) { a.st = st; a.stT = 0; if (anim) this.play(a, anim); }

  // ------------------------------------------------------------ damage
  heal(a, n) { if (a.dead) return; const before = a.hp; a.hp = Math.min(a.maxHp, a.hp + n * (a.hero ? this.S.healMul : 1)); if (a.hp - before >= 1) this.emit('heal', { a, n: Math.round(a.hp - before) }); }
  gain(n) { const p = this.p; p.light = clamp(p.light + n * (n > 0 ? this.S.lightMul : 1), 0, p.maxLight); }

  hurt(a, dmg, src, o = {}) {
    if (a.dead || a.inv > 0 && !o.force) {
      if (a.hero && !a.dead && a.dodgeT > 0 && F.perfectDodge && !a.perfect && T.dodgeSec - a.dodgeT < T.perfectDodgeSec + 0.1) this.perfectDodge();
      return 0;
    }
    if (a.hero) {
      const p = a;
      if (p.blocking && src && !o.unblockable) {
        if (p.blockT <= T.parrySec) {
          src.stun = T.parryStaggerSec; this.state(src, 'stun', 'stagger'); src.token = false;
          this.gain(T.parryLight * (this.S.tal.riposte ? 1.5 : 1)); this.freeze(T.hitStopHeavySec); if (F.riposte) p.riposte = T.riposteSec; this.emit('parry', { a: p, src }); p.parries = (p.parries || 0) + 1; return 0;
        }
        dmg *= 1 - T.blockReduction; this.emit('block', { a: p, src });
      }
      dmg *= this.diff.taken * (p.shield > 0 ? 0.5 : 1) * (p.brace ? 1 - T.braceReduction : 1);
      if (F.lastSliver && p.hp < p.maxHp * T.lastSliverFrac) dmg *= T.lastSliverMult;
      if (F.lastSliver && dmg >= p.hp && p.hp > p.maxHp * 0.3) dmg = p.hp - 1;
      if (this.god) dmg = 0;
      if (dmg >= p.hp && p.wind) { p.wind = false; dmg = 0; p.hp = p.maxHp * 0.3; p.inv = 2; this.emit('secondWind', { a: p }); }
      if (F.mercy) p.inv = Math.max(p.inv, o.dot ? 0 : T.mercySec * (p.blocking ? 0.5 : 1));
      p.sinceHurt = 0; p.taken = (p.taken || 0) + dmg;
    } else {
      if (src?.hero) dmg *= this.diff.dealt;
      if (a.objective && src?.ward) dmg *= (7.5 / src.D.dmg) * (this.scale / (this.dscale || this.scale)) * (src.elite ? 0.8 : 1) / (src.dmgMul || 1);
      if (a.mark > 0) dmg *= 1.5; if (a.stun > 0) dmg *= 1.25; if (a.shield > 0) dmg *= 0.5;
      dmg *= 1 - (a.D?.armor || 0) * (o.heavy ? 0.3 : 1);
    }
    if (src?.buff > 0) dmg *= 1.4;
    if (src?.leech && src.buff > 0) src.hp = Math.min(src.maxHp, src.hp + dmg * src.leech);
    dmg = Math.max(0, dmg); a.hp -= dmg; a.flash = T.flashSec;
    if (a.remote) { if (src?.hero || src?.team === 0) this.emit('remoteHit', { a, n: dmg }); a.hp = Math.max(1, a.hp); }
    if (a.floor && a.hp < a.maxHp * a.floor) { a.hp = a.maxHp * a.floor; if (!a.yielded) { a.yielded = true; this.emit('yield', { a }); } }
    if (o.knock && src && a.ai !== 'giant' && !a.fixed) { const y = yawTo(src, a), k = o.knock * (a.hero ? 0.6 : 1); a.kx = Math.sin(y) * k; a.kz = Math.cos(y) * k; }
    this.emit('hit', { a, src, n: Math.round(dmg), crit: !!o.crit, heavy: !!o.heavy, color: o.color });
    if (a.hp <= 0) { a.hp = 0; this.kill(a, src); return dmg; }
    if (!a.hero && a.ai !== 'giant' && !a.fixed && (o.stagger || ((a.poise || 0) < this.t && (o.heavy ? !a.boss || this.R() < 0.35 : a.st !== 'windup' && !a.elite)))) {
      a.poise = this.t + T.poiseSec * (a.boss ? 2.5 : 1);
      { a.stun = Math.max(a.stun, o.stagger || (o.heavy ? 0.6 : 0.25)); a.token = false; this.state(a, 'stun', o.heavy ? 'stagger' : this.R() < 0.5 ? 'hit1' : 'hit2'); }
    }
    if (a.hero && dmg > 0 && !o.dot) { this.emit('hurt', { a, src, n: dmg }); }
    return dmg;
  }
  kill(a, src) {
    a.dead = true; a.token = false; a.deadT = 0; this.state(a, 'dead', 'death');
    if (a.team === 1) {
      this.kills++;
      if (!a.noLoot) { this.drops.push({ x: a.x, z: a.z, kind: 'light', t: 0 }); if (this.R() < 0.5) this.drops.push({ x: a.x + 0.5, z: a.z, kind: this.R() < 0.3 ? 'heal' : 'coin', t: 0 }); }
      if (src?.hero) { this.freeze(T.hitStopKillSec); if (F.slowMo && (a.boss || a.elite || !this.foes.length)) this.slow = T.slowMoSec; }
    }
    this.emit('kill', { a, src });
  }
  freeze(s) { if (F.hitStop) this.stop = Math.max(this.stop, s); }
  perfectDodge() { const p = this.p; p.perfect = true; this.gain(T.perfectDodgeLight * (this.S.tal.riposte ? 1.5 : 1)); if (F.slowMo) this.slow = 0.35; p.cds = p.cds.map(c => Math.max(0, c - 1.5)); if (F.riposte) p.riposte = T.riposteSec; this.emit('perfect', { a: p }); }

  nearest(a, range = 1e9, cone = 7, dir = a.yaw, team = a.team === 0 ? 1 : 0) {
    let best = null, bs = 1e9;
    for (const o of this.actors) {
      if (o.dead || o.team !== team || o.hidden) continue;
      const d = dist(a, o) - o.r; if (d > range) continue;
      const ang = Math.abs(angDiff(dir, yawTo(a, o))); if (ang > cone && d > 1) continue;
      const s = d + ang * 2; if (s < bs) { bs = s; best = o; }
    }
    return best;
  }
  inRadius(c, r, team) { return this.actors.filter(o => !o.dead && o.team === team && !o.hidden && dist(c, o) - o.r <= r); }

  // ------------------------------------------------------------ step
  step(dt, inp = noInput()) {
    if (this.stop > 0) { this.stop -= dt; this.queue(inp); return; }
    if (this.slow > 0) { this.slow -= dt; dt *= T.slowMoScale; }
    this.t += dt;
    if (this.p && !this.p.dead) this.stepPlayer(dt, inp);
    for (const a of this.actors) {
      a.stT += dt; a.flash -= dt; a.inv -= dt; a.mark -= dt; a.buff -= dt; a.shield -= dt; a.root -= dt;
      if (a.dead) { a.deadT += dt; }
      else if (!a.hero) {
        if (a.life !== undefined && (a.life -= dt) <= 0) { a.dead = true; a.gone = true; a.deadT = 9; this.emit('vanish', { a }); continue; }
        if (a.ai && !a.puppet) this.stepAI(a, dt);
      }
      if (a.kx || a.kz) { a.x += a.kx * dt; a.z += a.kz * dt; const k = Math.exp(-T.knockDecay * dt); a.kx *= k; a.kz *= k; if (Math.abs(a.kx) + Math.abs(a.kz) < 0.05) a.kx = a.kz = 0; }
      if (a.air > 0 || a.vy) { if (!a.hero || a.mode !== 'fly') { a.vy = (a.vy || 0) - 22 * dt; a.y += a.vy * dt; if (a.y <= 0) { a.y = 0; a.vy = 0; if (a.air > 0) { a.air = 0; this.emit('slam', { a }); if (a.slam) { const s = a.slam; a.slam = null; this.hurt(a, s.dmg, this.p, { heavy: true, color: s.color }); } } } } }
      if (!a.fixed && !a.puppet && !(a.hero && a.mode === 'fly')) confine(this.L, a, Math.min(a.r, 1.5));
    }
    this.separate();
    this.stepShots(dt); this.stepZones(dt); this.stepDrops(dt);
    if (this.actors.some(a => a.dead && a.deadT > 8 && !a.hero && !a.keep)) this.actors = this.actors.filter(a => !(a.dead && a.deadT > 8 && !a.hero && !a.keep));
  }
  separate() {
    const A = this.actors;
    for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
      const a = A[i], b = A[j]; if (a.dead || b.dead || a.ghost || b.ghost || Math.abs(a.y - b.y) > 2) continue;
      const dx = b.x - a.x, dz = b.z - a.z, r = a.r + b.r, d2 = dx * dx + dz * dz; if (d2 >= r * r) continue;
      const d = Math.sqrt(d2) || 0.01, push = (r - d) / d, wa = a.fixed || a.ai === 'giant' || a.puppet ? 0 : b.fixed || b.ai === 'giant' || b.puppet ? 1 : 0.5;
      if ((a.fixed || a.puppet) && (b.fixed || b.puppet)) continue;
      a.x -= dx * push * wa; a.z -= dz * push * wa; b.x += dx * push * (1 - wa); b.z += dz * push * (1 - wa);
    }
  }

  // ------------------------------------------------------------ player
  queue(inp) {
    const p = this.p; if (!p) return;
    for (const k of ['light', 'heavy', 'dodge', 'a0', 'a1', 'a2', 'tonic']) if (inp.hit[k]) { p.queued = { k, t: F.buffer ? T.bufferSec : 0.02 }; }
  }
  move(a, mx, mz, speed, dt, accel = T.accelSec) {
    const tx = mx * speed, tz = mz * speed, moving = mx || mz, rev = tx * a.vx + tz * a.vz < 0;
    const rate = (Math.max(speed, 4) / (moving ? accel : T.stopSec)) * (rev ? T.turnBoost : 1) * dt;
    const dx = tx - a.vx, dz = tz - a.vz, d = Math.hypot(dx, dz);
    if (d <= rate) { a.vx = tx; a.vz = tz; } else { a.vx += (dx / d) * rate; a.vz += (dz / d) * rate; }
    a.x += a.vx * dt; a.z += a.vz * dt;
  }
  stepPlayer(dt, inp) {
    const p = this.p, S = this.S;
    this.queue(inp);
    if (p.queued && (p.queued.t -= dt) < 0) p.queued = null;
    for (let i = 0; i < 3; i++) p.cds[i] = Math.max(0, p.cds[i] - dt);
    p.dodgeCd -= dt; p.tonicCd -= dt; p.comboT -= dt; p.sinceHurt += dt; p.riposte -= dt; if (p.comboT <= 0) p.combo = 0;
    this.gain(T.lightRegen * dt * (p.surge ? 3 : 1));
    if (p.surge) { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.05 * dt); }
    // Radiants burn Stormlight to knit wounds.
    if (S.ideal > 0 && p.hp < p.maxHp && p.light > 10 && p.sinceHurt > T.lightHealDelaySec && !this.calm) { p.hp = Math.min(p.maxHp, p.hp + (T.lightHealPerSec * p.maxHp) / 100 * dt * 0.5); p.light -= T.lightHealCost * dt; }
    if ((this.calm || S.tal.unbroken) && p.sinceHurt > 4) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * (this.calm ? 0.2 : 0.03) * dt);

    let { mx, mz } = inp; const mag = Math.hypot(mx, mz); if (mag > 1) { mx /= mag; mz /= mag; }
    if (p.mode === 'fly') return this.stepFly(p, dt, inp, mx, mz);
    if (p.locked) { mx = mz = 0; p.queued = null; }
    const q = p.queued?.k, take = () => { p.queued = null; };
    const busy = p.st === 'attack' || p.st === 'cast';
    const canAct = !busy || p.stT >= p.cancelAt;
    p.brace = p.mode === 'carry' && !!(inp.held.block || inp.held.heavy || inp.held.light);

    if (q && p.mode === 'ground') {
      if (q === 'dodge' && p.dodgeCd <= 0 && !(p.st === 'attack' && p.heavy && p.stT < p.windup)) { take(); this.dodge(p, mx, mz, mag); }
      else if (q === 'tonic') { take(); this.tonic(p); }
      else if (canAct && p.dodgeT <= 0.08) {
        if (q === 'light' || q === 'heavy') { take(); this.attack(p, q === 'heavy', mx, mz, mag); }
        else if (q[0] === 'a') { take(); this.cast(p, +q[1], mx, mz, mag); }
      }
    } else if (q && p.mode !== 'ground') take();

    const wantBlock = !!inp.held.block && p.mode === 'ground' && canAct && p.dodgeT <= 0;
    if (wantBlock && !p.blocking) { p.blockT = 0; if (busy) this.state(p, 'idle'); this.play(p, 'block'); }
    p.blocking = wantBlock; if (wantBlock) p.blockT += dt;

    if (p.dodgeT > 0) {
      p.dodgeT -= dt; const sp = T.dodgeSpeed * (0.45 + 0.55 * Math.max(p.dodgeT, 0) / T.dodgeSec);
      p.vx = Math.sin(p.yaw) * sp; p.vz = Math.cos(p.yaw) * sp; p.x += p.vx * dt; p.z += p.vz * dt;
      if (p.dodgeT <= 0) { p.vx *= T.dodgeCarry; p.vz *= T.dodgeCarry; this.state(p, 'idle'); }
      return;
    }
    if (p.st === 'attack' || p.st === 'cast') {
      this.stepAttack(p, dt);
      if (p.st !== 'idle' && !(mag > 0.3 && p.stT > p.cancelAt + 0.08)) return;
      if (p.st !== 'idle') this.state(p, 'idle');
    }
    let sp = p.mode === 'carry' ? T.carrySpeed * (p.brace ? 0.25 : 1) : p.mode === 'sneak' ? (inp.held.sprint ? T.runSpeed : T.sneakSpeed) : (inp.held.sprint ? T.sprintSpeed : T.runSpeed) * S.speed;
    if (p.pace) sp = Math.min(sp, p.pace);
    if (p.blocking) sp *= 0.4; if (p.slowT > 0) { p.slowT -= dt; sp *= 0.5; }
    p.sprinting = !!inp.held.sprint && mag > 0.3 && !p.pace;
    this.move(p, mx, mz, sp, dt);
    if (mag > 0.1) p.yaw = turnTo(p.yaw, Math.atan2(mx, mz), T.turnRate * dt * (p.mode === 'carry' ? 0.3 : 1));
    else if (p.blocking) { const f = this.nearest(p, 8); if (f) p.yaw = turnTo(p.yaw, yawTo(p, f), 10 * dt); }
  }
  stepFly(p, dt, inp, mx, mz) {
    const sp = inp.held.sprint || inp.held.dodge ? T.flyBoost : T.flySpeed;
    this.move(p, mx, mz, sp, dt, T.flyAccelSec); p.boost = sp === T.flyBoost;
    const ty = clamp(p.y + (inp.up || 0) * T.flyClimb * dt, 2, 60);
    p.y = inp.up ? ty : p.flyTo !== undefined ? damp(p.y, p.flyTo, 1.5, dt) : p.y;
    if (Math.hypot(mx, mz) > 0.1) p.yaw = turnTo(p.yaw, Math.atan2(mx, mz), 6 * dt);
    const lim = Math.max(this.L.hx, this.L.hz) + 50, d = Math.hypot(p.x, p.z); if (d > lim) { p.x *= lim / d; p.z *= lim / d; }
    p.queued = null;
  }
  dodge(p, mx, mz, mag) {
    if (mag > 0.2) p.yaw = Math.atan2(mx, mz);
    p.dodgeT = T.dodgeSec; p.inv = Math.max(p.inv, T.dodgeIFramesSec); p.dodgeCd = T.dodgeSec + T.dodgeCooldownSec * this.S.dodgeCd; p.perfect = false; p.blocking = false;
    // A blow about to land also counts as a perfect dodge.
    if (F.perfectDodge && this.actors.some(a => a.team === 1 && !a.dead && a.st === 'windup' && a.windup - a.stT < T.perfectDodgeSec + 0.1 && dist(a, p) < a.D.range + 2.5)) this.perfectDodge();
    this.state(p, 'dodge', 'roll'); this.emit('dodge', { a: p });
  }
  tonic(p) {
    if (p.tonics <= 0 || p.tonicCd > 0 || p.hp >= p.maxHp) return this.emit('refuse', { why: p.tonics <= 0 ? 'No tonics left' : p.hp >= p.maxHp ? 'Health is full' : '' });
    p.tonics--; p.tonicCd = T.tonicCooldownSec; this.heal(p, p.maxHp * T.tonicHeal); this.emit('tonic', { a: p });
  }
  aim(p, mx, mz, mag, range) {
    const dir = mag > 0.2 ? Math.atan2(mx, mz) : p.yaw;
    const f = F.magnet ? this.nearest(p, range, T.magnetConeDeg * RAD, dir) || this.nearest(p, range * 0.8) : null;
    p.yaw = f ? yawTo(p, f) : dir; return f;
  }
  attack(p, heavy, mx, mz, mag) {
    const f = this.aim(p, mx, mz, mag, T.magnetRange);
    p.heavy = heavy; p.combo = heavy ? 0 : (p.combo % 3) + 1; p.finisher = p.combo === 3;
    p.windup = heavy ? T.heavyWindupSec : T.lightWindupSec; const act = heavy ? T.heavyActiveSec : T.lightActiveSec, rec = heavy ? T.heavyRecoverSec : T.lightRecoverSec * (p.finisher ? 1.4 : 1);
    p.dur = p.windup + act + rec; p.cancelAt = p.windup + act + 0.04; p.struck = false; p.target = f; p.comboT = p.dur + T.comboResetSec; p.onHit = null;
    this.state(p, 'attack', heavy ? 'heavy' : 'light' + p.combo); this.emit('swing', { a: p, heavy, n: p.combo });
  }
  stepAttack(p, dt) {
    const f = p.target;
    if (p.dashV && p.stT < p.dur * 0.7) { p.x += Math.sin(p.yaw) * p.dashV * dt; p.z += Math.cos(p.yaw) * p.dashV * dt; for (const o of this.inRadius(p, 1.6, 1)) if (!p.dashHit.has(o.id)) { p.dashHit.add(o.id); this.hurt(o, p.dashDmg, p, { heavy: true, knock: 6, color: p.dashColor }); } }
    else if (p.stT < p.windup + 0.05 && f && !f.dead) {
      p.yaw = turnTo(p.yaw, yawTo(p, f), 20 * dt); const gap = dist(p, f) - f.r - 1.3;
      if (gap > 0 && p.st === 'attack') { const s = Math.min(gap, T.lungeSpeed * dt); p.x += Math.sin(p.yaw) * s; p.z += Math.cos(p.yaw) * s; }
    }
    p.vx = p.vz = 0;
    if (!p.struck && p.stT >= p.windup) {
      p.struck = true;
      if (p.onHit) { const h = p.onHit; p.onHit = null; h(); } else this.strike(p);
    }
    if (p.stT >= p.dur) { p.dashV = 0; this.state(p, 'idle'); }
  }
  strike(p) {
    const S = this.S, heavy = p.heavy, range = (heavy ? T.heavyRange : T.lightRange) * (p.reach || 1), arc = ((heavy ? T.heavyArcDeg : T.lightArcDeg) * RAD) / 2;
    let base = (heavy ? T.heavyDamage * (S.tal.brk ? 1.25 : 1) : T.lightDamage * (S.tal.keen ? 1.15 : 1) * (p.finisher ? T.finisherMult : 1)) * S.dmg * (p.surge ? 1.3 : 1), n = 0;
    const hits = this.inRadius(p, range, 1).sort((a, b) => (a === p.target ? -1 : b === p.target ? 1 : dist(a, p) - dist(b, p)));
    const rip = p.riposte > 0;
    for (const o of hits) {
      if (Math.abs(angDiff(p.yaw, yawTo(p, o))) > arc && dist(p, o) > o.r + 0.8) continue;
      const crit = rip || this.R() < S.crit; if (n >= 4) break;
      if (rip && !n) { p.riposte = 0; this.emit('riposte', { a: p, b: o }); }
      this.hurt(o, base * (rip ? T.riposteMult : crit ? 1.6 : 1) * (n ? T.cleaveFalloff : 1), p, { crit, heavy: heavy || p.finisher || rip, knock: heavy ? T.heavyKnockback : p.finisher ? 8 : T.knockback * 0.6, stagger: heavy && S.tal.brk ? 1.2 : 0 }); n++;
    }
    if (n) { this.gain(T.lightPerHit * (heavy ? 1.5 : 1)); this.freeze(heavy || p.finisher || rip ? T.hitStopHeavySec : T.hitStopLightSec); this.emit('impact', { a: p, heavy: heavy || p.finisher || rip }); }
    if (n && p.finisher && S.tal.tempest) { for (const o of this.inRadius(p, 5, 1)) this.hurt(o, base * 0.5, p, { knock: 6 }); this.emit('nova', { x: p.x, z: p.z, r: 5, color: '#bfe0ff' }); }
  }

  // ------------------------------------------------------------ abilities
  cast(p, i, mx, mz, mag) {
    const A = this.S.kit[i]; if (!A) return false;
    if (p.cds[i] > 0) { this.emit('refuse', { why: `${A.name} is recharging`, slot: i }); return false; }
    if (p.light < A.cost) { this.emit('refuse', { why: 'Not enough Stormlight', slot: i }); return false; }
    const needs = ['launch', 'blink', 'bolt', 'rain'].includes(A.kind);
    const f = this.aim(p, mx, mz, mag, A.kind === 'dash' ? A.r : 18) || (needs ? this.nearest(p, 22) : null);
    if (needs && !f) { this.emit('refuse', { why: 'No target in reach', slot: i }); return false; }
    if (f) p.yaw = yawTo(p, f);
    p.light -= A.cost; p.cds[i] = A.cd * this.S.cdr;
    const dmg = A.dmg * this.S.power * (p.surge ? 1.3 : 1), o = { heavy: true, color: A.color, knock: 7, stagger: A.stun || 0 };
    p.windup = 0.12; p.dur = 0.4; p.cancelAt = 0.3; p.struck = false; p.target = f; p.dashV = 0; p.heavy = false;
    this.state(p, 'cast', A.kind === 'dash' ? 'dash' : A.kind === 'nova' || A.kind === 'buff' || A.kind === 'heal' ? 'shout' : 'cast');
    this.emit('cast', { a: p, ab: A, slot: i });
    const area = (c, r, extra = {}) => { for (const e of this.inRadius(c, r, 1)) { this.hurt(e, dmg, p, { ...o, ...extra }); if (A.kind === 'root' && !e.dead) { e.root = e.ai === 'giant' ? A.dur * 0.4 : A.dur; } } };
    if (A.heal) { this.heal(p, p.maxHp * A.heal); if (A.allies || A.kind === 'buff') for (const a of this.allies) this.heal(a, a.maxHp * A.heal); }
    if (A.selfDmg) p.hp = Math.max(1, p.hp - p.maxHp * A.selfDmg);
    switch (A.kind) {
      case 'dash': p.dashV = A.r / 0.28; p.dur = 0.4; p.dashHit = new Set(); p.dashDmg = dmg; p.dashColor = A.color; p.inv = Math.max(p.inv, 0.4); p.onHit = () => {}; break;
      case 'nova': p.onHit = () => { area(p, A.r, { knock: 12 }); this.emit('nova', { x: p.x, z: p.z, r: A.r, color: A.color, big: A.r > 8 }); if (A.light) this.gain(A.light); }; break;
      case 'root': p.onHit = () => { area(p, A.r, { knock: 0, heavy: false }); this.emit('nova', { x: p.x, z: p.z, r: A.r, color: A.color, kind: 'root' }); }; break;
      case 'pull': p.onHit = () => { for (const e of this.inRadius(p, A.r, 1)) { if (e.ai !== 'giant') { e.x = p.x + (e.x - p.x) * 0.3; e.z = p.z + (e.z - p.z) * 0.3; } } area(p, A.r, { knock: 10, stagger: 1 }); this.emit('nova', { x: p.x, z: p.z, r: A.r, color: A.color, big: true, kind: 'pull' }); }; break;
      case 'cone': case 'wall': p.onHit = () => {
        for (const e of this.inRadius(p, A.r, 1)) if (Math.abs(angDiff(p.yaw, yawTo(p, e))) < (A.kind === 'cone' ? 0.7 : 0.45) || dist(p, e) < 2) this.hurt(e, dmg, p, o);
        this.emit(A.kind, { x: p.x, z: p.z, yaw: p.yaw, r: A.r, color: A.color }); }; break;
      case 'bolt': p.onHit = () => { const n = A.n || 1; for (let k = 0; k < n; k++) this.shoot(p, f, dmg, { color: A.color, off: (k - (n - 1) / 2) * 0.18, home: true, speed: 30 }); if (A.drain) this.gain(A.drain); }; break;
      case 'rain': p.onHit = () => { this.zones.push({ x: f.x, z: f.z, r: A.r, t: 0, warn: 0.45, dmg, team: 0, color: A.color, kind: 'rain', src: p }); }; break;
      case 'launch': p.onHit = () => {
        if (f.dead) return; this.emit('beam', { a: p, b: f, color: A.color });
        if (f.ai === 'giant' || f.fixed) this.hurt(f, dmg * 1.2, p, o);
        else { f.air = 1; f.vy = 13; f.y = 0.01; f.slam = { dmg, color: A.color }; f.stun = 1.6; f.token = false; this.state(f, 'stun', 'fall'); }
      }; break;
      case 'blink': { this.emit('blink', { x: p.x, z: p.z, color: A.color }); const y = yawTo(p, f), d = f.r + 1.2; p.x = f.x + Math.sin(y) * d; p.z = f.z + Math.cos(y) * d; confine(this.L, p); p.yaw = yawTo(p, f); p.inv = Math.max(p.inv, 0.4); this.play(p, 'heavy');
        p.onHit = () => { this.hurt(f, dmg, p, { ...o, crit: true }); this.emit('blink', { x: p.x, z: p.z, color: A.color }); }; break; }
      case 'heal': p.onHit = () => { if (A.light) this.gain(A.light); this.emit('aura', { a: p, color: A.color }); }; break;
      case 'shield': p.shield = A.dur; p.onHit = () => this.emit('aura', { a: p, color: A.color }); break;
      case 'buff': for (const a of [p, ...this.allies]) { a.buff = A.dur; a.leech = A.leech || 0; } p.onHit = () => this.emit('aura', { a: p, color: A.color }); break;
      case 'mark': p.onHit = () => { for (const e of this.inRadius(p, A.r, 1)) e.mark = A.dur; this.emit('nova', { x: p.x, z: p.z, r: A.r, color: A.color, kind: 'mark' }); }; break;
      case 'decoy': { const d = this.actor({ team: 0, decoy: true, taunt: true, x: p.x + Math.sin(p.yaw) * 2, z: p.z + Math.cos(p.yaw) * 2, yaw: p.yaw, hp: 1e6, maxHp: 1e6, life: A.dur, fixed: true, look: 'decoy', name: 'Illusion' }); confine(this.L, d);
        this.zones.push({ x: d.x, z: d.z, r: A.r, t: 0, warn: A.dur, dmg, team: 0, color: A.color, kind: 'burst', src: p, quiet: true }); p.onHit = () => this.emit('blink', { x: d.x, z: d.z, color: A.color }); break; }
      case 'summon': p.onHit = () => { for (let k = 0; k < A.n; k++) { const s = around(this.L, this.R, p, 1.5, 3); const a = this.ally(s.x, s.z, { life: A.dur, summoned: A.id, dmg: 9 * this.S.power, tint: A.color }); this.emit('blink', { x: a.x, z: a.z, color: A.color }); } }; break;
    }
    return true;
  }
  shoot(src, tgt, dmg, o = {}) {
    const yaw = yawTo(src, tgt) + (o.off || 0), sp = o.speed || 20;
    this.shots.push({ x: src.x, y: src.y + 1.3, z: src.z, vx: Math.sin(yaw) * sp, vz: Math.cos(yaw) * sp, sp, team: src.team, src, tgt, dmg, life: 2, ...o });
    this.emit('shoot', { a: src, color: o.color });
  }
  stepShots(dt) {
    for (const s of this.shots) {
      s.life -= dt;
      if (s.home && s.tgt && !s.tgt.dead) { const y = turnTo(Math.atan2(s.vx, s.vz), yawTo(s, s.tgt), 8 * dt); s.vx = Math.sin(y) * s.sp; s.vz = Math.cos(y) * s.sp; }
      s.x += s.vx * dt; s.z += s.vz * dt;
      for (const a of this.actors) {
        if (a.dead || a.team === s.team || a.team === 2 || a.hidden) continue;
        if (dist(a, s) < (a.hero ? T.hurtRadius + 0.25 : a.r + 0.3)) { this.hurt(a, s.dmg, s.src, { color: s.color, knock: 2 }); s.life = 0; this.emit('spark', { x: s.x, y: s.y, z: s.z, color: s.color }); break; }
      }
    }
    this.shots = this.shots.filter(s => s.life > 0);
  }
  stepZones(dt) {
    for (const z of this.zones) {
      z.t += dt; if (z.owner && (z.owner.dead || (z.owner.st === 'stun' && !(z.late && z.t > z.owner.windup)))) { z.done = true; continue; }
      if (z.t < z.warn || z.done) continue; z.done = true;
      for (const a of this.inRadius(z, z.r, z.team === 0 ? 1 : 0)) if (!a.fixed || a.objective) this.hurt(a, z.dmg, z.src, { heavy: true, color: z.color, knock: 6, unblockable: true });
      if (z.leap && !z.leap.dead) { const f = z.leap, d = dist(f, z); if (d > 0.5 && d < 16) { f.kx = ((z.x - f.x) / d) * d * T.knockDecay; f.kz = ((z.z - f.z) / d) * d * T.knockDecay; } }
      if (z.team === 1 && this.p && !this.p.dead && this.p.inv > 0 && this.p.dodgeT > 0 && dist(this.p, z) < z.r + 1 && !this.p.perfect && F.perfectDodge) this.perfectDodge();
      this.emit('blast', { x: z.x, z: z.z, r: z.r, color: z.color, kind: z.kind });
    }
    this.zones = this.zones.filter(z => !z.done);
  }
  stepDrops(dt) {
    const p = this.p; if (!p) return;
    for (const d of this.drops) {
      d.t += dt; const r = dist(d, p);
      if (d.t > 0.4 && r < T.magnetPickup * 1.6) { const s = Math.min(r, (8 + d.t * 6) * dt); d.x += ((p.x - d.x) / (r || 1)) * s; d.z += ((p.z - d.z) / (r || 1)) * s; }
      if (d.t > 0.4 && r < 1) { d.got = true; if (d.kind === 'light') this.gain(12); else if (d.kind === 'heal') this.heal(p, p.maxHp * 0.12); this.emit('pickup', { kind: d.kind, x: d.x, z: d.z }); }
    }
    this.drops = this.drops.filter(d => !d.got && d.t < 30);
  }

  // ------------------------------------------------------------ foes and allies
  pickTarget(a) {
    if (a.team === 0) return this.nearest(a, a.guard ? 16 : 30) ;
    let best = null, bs = 1e9;
    for (const o of this.actors) {
      if (o.dead || o.team !== 0 || o.hidden) continue;
      let s = dist(a, o); if (o.taunt) s -= 100; if (o.hero) s -= 4; if (o.objective) s -= a.siege ? 100 : -6;
      if (s < bs) { bs = s; best = o; }
    }
    return best;
  }
  tokens(ranged) { let n = 0; for (const a of this.actors) if (a.token && !a.dead && !!a.rtok === ranged) n++; return n; }
  stepAI(a, dt) {
    if (a.air > 0) return;
    if (a.stun > 0) { a.stun -= dt; a.vx = a.vz = 0; a.chain = 0; if (a.stun <= 0) { this.state(a, 'idle'); a.cd = Math.max(a.cd, 0.5); } return; }
    if (a.drive && !this.peace) return;
    if (a.hold || this.peace) { a.vx = a.vz = 0; return; }
    a.cd -= dt;
    if (a.hover) a.y = damp(a.y, a.st === 'windup' || a.st === 'recover' || a.root > 0 ? 0.3 : a.hover, 4, dt);
    const D = a.D, tgt = (a.st === 'windup' && a.tgt && !a.tgt.dead) ? a.tgt : (a.tgt = this.pickTarget(a));
    if (!tgt) {
      const lead = a.team === 0 && this.p; if (lead && !a.guard && dist(a, lead) > 4) this.walk(a, lead, a.speed * 1.1, dt); else this.move(a, 0, 0, 0, dt);
      if (a.st !== 'idle') this.state(a, 'idle'); return;
    }
    const d = dist(a, tgt) - tgt.r, ranged = a.ai === 'ranged' || a.ai === 'caster';
    if (a.st === 'windup') {
      a.vx = a.vz = 0;
      if (a.stT < a.windup * 0.6) a.yaw = turnTo(a.yaw, yawTo(a, tgt), 8 * dt);
      if (a.stT >= a.windup) this.release(a, tgt);
      return;
    }
    if (a.st === 'recover') {
      this.move(a, 0, 0, 0, dt);
      if (a.chain > 0 && a.stT > 0.18) { a.chain--; if (d < D.range + 1.5) return this.windup(a, tgt, 'swing', true); a.chain = 0; }
      if (a.stT > T.foeRecoverSec * (a.boss ? 0.8 : 1)) { this.state(a, 'idle'); a.token = false; } return;
    }
    const reach = D.range * (a.reachMul || 1);
    // special movement
    if (a.cd <= 0 && a.root <= 0) {
      if (a.ai === 'blink' && d > 5 && d < 25 && this.R() < 0.05 + (a.boss ? 0.05 : 0)) {
        this.emit('blink', { x: a.x, z: a.z, color: a.kind === 'pursuer' ? '#ff3030' : '#c0c8ff' });
        const y = tgt.yaw + this.R.range(1.5, 4.7); a.x = tgt.x + Math.sin(y) * 2.2; a.z = tgt.z + Math.cos(y) * 2.2; confine(this.L, a); a.yaw = yawTo(a, tgt);
        this.emit('blink', { x: a.x, z: a.z, color: a.kind === 'pursuer' ? '#ff3030' : '#c0c8ff' }); a.cd = 0.35; return;
      }
      const special = (a.boss || a.elite) && !ranged && a.ai !== 'giant' && d < 14 && (a.specCd = (a.specCd ?? 4) - dt) <= 0;
      if (special) { a.specCd = this.R.range(5, 8) * (a.fury ? 0.7 : 1); return this.windup(a, tgt, d > 5 ? 'charge' : a.fury && this.R() < 0.5 ? 'stomp' : 'quake'); }
      // Foes the camera cannot see hold their blow a moment longer.
      if (this.viewYaw !== undefined && tgt.hero && !a.boss && a.ai !== 'giant' && a.team === 1 && Math.abs(angDiff(this.viewYaw, yawTo(tgt, a))) > 1.3) { a.offT = (a.offT || 0) + dt; if (a.offT < T.offscreenGraceSec * 2) { a.cd = Math.max(a.cd, 0.05); } } else a.offT = 0;
      if (d <= reach || (a.ai === 'giant' && d < 30)) {
        const lim = !F.tokens || a.team === 0 || !tgt.hero || a.boss || a.elite ? 99 : ranged ? T.rangedTokens : (this.p.hp < this.p.maxHp * 0.3 ? 1 : this.diff.tokens);
        if (this.tokens(ranged) < lim) {
          if (a.team === 1 && tgt.hero) { a.token = true; a.rtok = ranged; }
          let mv = ranged ? (a.ai === 'caster' ? 'quake' : 'shoot') : a.ai === 'giant' ? (d > reach ? 'quake' : this.R.pick(['sweep', 'quake', 'stomp'])) : a.ai === 'brute' && this.R() < 0.4 ? 'stomp' : 'swing';
          if (a.elite && mv === 'swing' && !a.mundane && this.R() < T.eliteCombo * (a.fury ? 1.8 : 1)) a.chain = a.fury && this.R() < 0.4 ? 2 : 1;
          return this.windup(a, tgt, mv);
        }
        a.cd = 0.3 + this.R() * 0.5;
      }
    }
    if (a.root > 0) { this.move(a, 0, 0, 0, dt); a.yaw = turnTo(a.yaw, yawTo(a, tgt), 6 * dt); return; }
    const want = ranged ? reach * 0.6 : a.ai === 'giant' ? reach * 0.7 : a.cd > 0 && a.team === 1 && !a.boss ? Math.max(reach + 1.5, 3.5) : reach * 0.8;
    if (d > want + 0.4) this.walk(a, tgt, a.speed * (a.ai === 'flyer' ? 1.2 : 1), dt);
    else {
      const y = yawTo(a, tgt); let mx = 0, mz = 0;
      if (ranged && d < 5) { mx = -Math.sin(y); mz = -Math.cos(y); }
      else if (a.team === 1 && a.ai !== 'giant' && !ranged) { mx = Math.cos(y) * a.orbit; mz = -Math.sin(y) * a.orbit; if (this.R() < 0.005) a.orbit *= -1; }
      this.move(a, mx, mz, T.foeCircleSpeed, dt); a.yaw = turnTo(a.yaw, y, 8 * dt);
    }
  }
  walk(a, to, sp, dt) {
    let y = yawTo(a, to);
    // steer around the nearest obstacle in the way
    for (const o of this.L.solids) {
      const ox = o.x - a.x, oz = o.z - a.z, d = Math.hypot(ox, oz); if (d > o.r + 2.5 || d > dist(a, to)) continue;
      const rel = angDiff(y, Math.atan2(ox, oz)); if (Math.abs(rel) < 1.2) { y -= Math.sign(rel || 1) * (1.3 - Math.abs(rel)); break; }
    }
    this.move(a, Math.sin(y), Math.cos(y), sp, dt); a.yaw = turnTo(a.yaw, y, 10 * dt);
  }
  windup(a, tgt, mv, chained) {
    a.mv = mv; a.windup = Math.max(T.telegraphMinSec, a.D.windup * (mv === 'stomp' || mv === 'quake' ? 1.35 : 1) * (a.boss && mv === 'swing' ? 0.9 : 1) * (chained ? 0.8 : 1));
    if (mv === 'charge') a.windup = 0.7; if (mv === 'quake' && a.ai !== 'caster' && a.ai !== 'giant') a.windup = 1.0;
    const col = a.color || (a.kind === 'stormform' ? '#ff3040' : a.kind === 'spren' ? '#b080ff' : '#ff5030');
    const zone = (x, z, r, k = 1, late = 0) => this.zones.push({ x, z, r, t: 0, warn: a.windup + late, dmg: a.dmg * k, team: a.team, color: col, kind: a.kind === 'stormform' ? 'lightning' : a.ai === 'caster' || a.color ? 'voidlight' : 'quake', src: a, owner: a, late: late > 0 });
    if (mv === 'quake') {
      zone(tgt.x, tgt.z, a.ai === 'giant' ? 4 : 2.8);
      if (a.fury && !a.mundane) this.pattern(a, tgt, zone);
      else if (a.boss || a.ai === 'giant') for (let i = 0; i < 3; i++) { const s = around(this.L, this.R, tgt, 3, 8); zone(s.x, s.z, 2.6, 0.8); }
    }
    if (mv === 'stomp') zone(a.x, a.z, a.ai === 'giant' ? a.D.range : 4.2, 1.1);
    a.aimAt = { x: tgt.x, z: tgt.z };
    this.state(a, 'windup', mv === 'shoot' ? 'shoot' : mv === 'quake' ? 'cast' : mv === 'swing' ? 'light' + (1 + (this.nid + Math.floor(this.t * 7)) % 3) : 'heavy');
    if (a.team === 1) this.emit('telegraph', { a, mv });
  }
  /** The shapes an enraged champion's blows take: a marching line, a closing ring or a cross. */
  pattern(a, tgt, zone) {
    const y = yawTo(a, tgt), k = (a.pat = ((a.pat ?? this.R.int(0, 2)) + 1) % 3), big = a.ai === 'giant' ? 1.3 : 1;
    if (k === 0) for (let i = 1; i <= 4; i++) zone(tgt.x + Math.sin(y) * i * 3.2 * big, tgt.z + Math.cos(y) * i * 3.2 * big, 2.2 * big, 0.8, i * 0.18);
    else if (k === 1) { const gap = this.R.int(0, 7); for (let i = 0; i < 8; i++) if (i !== gap && i !== (gap + 1) % 8) { const q = (i / 8) * 6.283; zone(tgt.x + Math.sin(q) * 5 * big, tgt.z + Math.cos(q) * 5 * big, 2.1 * big, 0.8, 0.6); } }
    else for (let i = 0; i < 4; i++) for (let j = 1; j <= 2; j++) { const q = y + 0.785 + (i * Math.PI) / 2; zone(tgt.x + Math.sin(q) * j * 3.4 * big, tgt.z + Math.cos(q) * j * 3.4 * big, 2 * big, 0.8, j * 0.25); }
  }
  release(a, tgt) {
    const mv = a.mv; a.cd = a.D.cd * this.R.range(0.8, 1.3) * (a.boss ? T.eliteCdMult : a.haste || 1) * (a.fury ? T.furyCdMult : 1);
    if (mv === 'shoot') this.shoot(a, tgt, a.dmg, { speed: 22, color: '#ffb080', arrow: true });
    else if (mv === 'charge') { const d = Math.min(dist(a, a.aimAt), 14); a.kx = Math.sin(a.yaw) * d * T.knockDecay; a.kz = Math.cos(a.yaw) * d * T.knockDecay; if (dist(tgt, a.aimAt) < 2.5) this.hurt(tgt, a.dmg * 1.2, a, { heavy: true, knock: 10 }); this.emit('impact', { a, heavy: true }); }
    else if (mv === 'swing' || mv === 'sweep') {
      const reach = a.D.range * (a.reachMul || 1) + (mv === 'sweep' ? 1.5 : 0.7);
      for (const o of this.inRadius(a, reach, a.team === 0 ? 1 : 0)) {
        if (a.team === 0 && o !== tgt) continue;
        if (Math.abs(angDiff(a.yaw, yawTo(a, o))) < (mv === 'sweep' ? 1.6 : 1.1) || dist(a, o) < 1.2) this.hurt(o, a.dmg * (o.team === 0 && !o.hero ? 0.6 : 1), a, { knock: a.ai === 'brute' || a.ai === 'giant' ? 10 : 4, heavy: mv === 'sweep' });
      }
      this.emit('foeSwing', { a, heavy: mv === 'sweep' });
    }
    this.state(a, 'recover');
  }
}
