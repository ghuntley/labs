// Ground simulation: movement, combat, companions and objectives.
// Deterministic for a given seed and input stream. No rendering here.
import { T, DIFFICULTY } from './tuning.js';
import { WEAPONS, FOES } from './defs.js';
import { clamp, lerp, damp, dampAngle, wrap, rng, approach, dist2 } from './util.js';

const DEG = Math.PI / 180;
export const blankInput = () => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, fire: false, alt: false, use: false, sprint: false, jump: false, dodge: false, crouch: false, rally: false, reload: false, aimO: null, aimD: null, assist: 0 });

export class Sim {
  constructor(world, o = {}) {
    this.w = world; this.rand = rng(o.seed || 7); this.t = 0;
    this.diff = DIFFICULTY[o.diff] || DIFFICULTY.normal;
    this.gap = o.gap || 0; this.ease = o.ease || 1;
    this.ents = []; this.shots = []; this.drops = []; this.items = []; this.events = []; this.zones = []; this.peers = new Map();
    this.nextId = 1; this.kills = 0; this.bonus = 0; this.obj = null; this.god = !!o.god; this.quick = !!o.quick;
    this.stats = { shots: 0, hits: 0, taken: 0 }; this.view = 0;
    const sp = world.anchor(o.spawn || 'start');
    this.p = { x: sp.x, y: world.height(sp.x, sp.z), z: sp.z, vx: 0, vy: 0, vz: 0, yaw: sp.yaw || 0, hp: T.maxHp, maxHp: T.maxHp, ground: true,
      coyote: 0, jumpBuf: 0, actBuf: 0, actQ: '', dodgeT: 0, dodgeCd: 0, dx: 0, dz: 0, mercy: 0, sinceHit: 9, crouch: false,
      heat: 0, lock: 0, coolT: 0, firing: false, cd: 0, altCd: 0, ammo: 0, mag: 0, reload: 0, nades: T.grenadeMax, nadeT: 0,
      combo: 0, comboT: 0, st: 'move', stT: 0, stN: 0, block: false, blockT: 0, draw: 0, carry: null, rallyCd: 0, buff: 0, dead: false, cause: '', speed: 0, useT: 0, focus: null, slow: 1 };
    this.suit = !!o.suit; this.setWeapon(o.weapon || 'none');
    this.rules = { ...(o.rules || {}) };
    if (this.rules.swim) { this.p.y = this.rules.swim * 0.5; this.p.ground = false; }
    this.prev = {};
    this.beam = null;
  }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  setWeapon(id) {
    const p = this.p; this.wid = id; p.weapon = WEAPONS[id] || WEAPONS.none; p.wid = id;
    p.mag = p.weapon.mag ? T[p.weapon.mag] : p.weapon.kind === 'bow' ? T.bowAmmo : 0; p.ammo = p.mag;
    p.heat = 0; p.lock = 0; p.reload = 0; p.draw = 0; p.firing = false; p.nades = T.grenadeMax; this.beam = null;
  }
  place(a) { const s = this.w.anchor(a), p = this.p; Object.assign(p, { x: s.x, z: s.z, y: this.rules.swim ? this.rules.swim * 0.5 : this.w.height(s.x, s.z), vx: 0, vy: 0, vz: 0, yaw: s.yaw || 0, ground: !this.rules.swim }); this.formYaw = p.yaw; }

  // ------------------------------------------------------------ spawning
  spawn(type, x, z, o = {}) {
    const d = FOES[type]; if (!d) throw new Error('unknown foe ' + type);
    const f = d.ai === 'static' || d.ai === 'turret' || d.ai === 'fly' || d.ai === 'boss' ? { x, z } : this.w.free(x, z, d.r);
    const k = d.harmless || d.ai === 'static' && !d.big ? 1 : this.diff.hp * (1 + this.gap) * (this.quick ? 0.3 : 1);
    const hp = (o.hp || d.hp) * k;
    const e = { id: this.nextId++, type, d, team: 'foe', x: f.x, z: f.z, yaw: o.yaw ?? this.rand() * 6.28,
      r: d.r, h: d.h, st: 'idle', stT: 0, pokes: 0, chain: 0, back: 0, unseen: 0, stunFor: T.stunS, cd: this.rand.range(0.8, 2.2), speed: 0, vx: 0, vy: 0, vz: 0, shots: 0, seen: 0, home: { x: f.x, z: f.z }, strafe: this.rand() < 0.5 ? 1 : -1, alive: true, ...o,
      y: this.w.height(f.x, f.z) + (d.hover || 0) + (o.y || 0), hp, maxHp: hp };
    if (d.ai === 'boss') e.y = o.y ?? 6;
    this.ents.push(e); return e;
  }
  ally(who, body, x, z, o = {}) {
    const f = this.w.free(x, z);
    const e = { id: this.nextId++, team: 'ally', who, body, x: f.x, z: f.z, y: this.w.height(f.x, f.z), yaw: o.yaw || 0, r: 0.4, h: 1.8, st: 'move', stT: 0, speed: 0, cd: this.rand.range(0.5, 2), alive: true, slot: this.ents.filter(e => e.team === 'ally' && e.follow).length, ...o };
    if (this.rules.swim) e.y = this.p.y;
    this.ents.push(e); return e;
  }
  npc(who) { return this.ents.find(e => e.who === who); }
  foes() { return this.ents.filter(e => e.team === 'foe' && e.alive); }
  hostiles() { return this.ents.filter(e => e.team === 'foe' && e.alive && !e.d.harmless); }

  // ------------------------------------------------------------ objectives
  // o.t: go | use | carry | fight | hold | survive | wait | escort | free
  setObjective(o) {
    const W = this.w, A = a => W.anchor(a);
    this.lastKill = 0; this.obj = { ...o, t0: this.t, n: 0, need: o.need || 1, done: false, wave: 0, time: o.time || 0, el: 0 };
    this.dropFocus = null; this.p.carry = null; this.p.focus = null;
    const ob = this.obj; this.items = []; this.zones = [];
    if (this.quick && ob.time) ob.time = Math.min(ob.time, 3);
    if (o.t === 'go') { ob.goal = A(o.at); ob.r = o.r || 3; }
    if (o.t === 'use' || o.t === 'free') {
      for (const [i, it] of (o.items || []).entries()) { const a = A(it.at); this.items.push({ ...it, i, x: a.x, z: a.z, y: W.height(a.x, a.z) + (it.y || 0), hold: it.hold ?? o.hold ?? T.useHoldS, prog: 0, done: false }); }
      ob.need = Math.min(this.items.length, o.need || (o.t === 'free' ? 0 : this.items.length));
      if (this.quick && o.t === 'free') ob.need = Math.min(ob.need, 1);
      if (o.exit) ob.goal = A(o.exit);
    }
    if (o.t === 'carry') {
      ob.goal = A(o.to); ob.need = this.quick ? 1 : (o.n || o.from.length);
      for (let i = 0; i < ob.need; i++) { const a = A(o.from[i % o.from.length]); const k = Math.floor(i / o.from.length); const f = W.free(a.x + k * 1.5, a.z + k); this.items.push({ i, x: f.x, z: f.z, y: W.height(f.x, f.z), label: o.take || 'Pick up', prop: o.prop || 'crate', carry: true, hold: 0.25, prog: 0, done: false }); }
      if (o.race) ob.rival = 0;
    }
    if (o.t === 'fight' || o.t === 'survive') {
      ob.waves = o.waves || [];
      if (o.adopt) { // creatures already on the field join this fight
        const old = this.foes(); for (const e of old) { e.wave = true; e.keep = false; }
        if (old.length) { ob.waves = [[]]; ob.need = old.length; this.nextWave(); }
      } 
      if (!ob.wave) { ob.need = ob.waves.reduce((s, w) => s + w.reduce((q, g) => q + this.waveN(g), 0), 0); this.nextWave(); }
    }
    if (o.spawn && o.t !== 'hold' && o.t !== 'escort') for (const g of o.spawn) this.spawnGroup(g);
    if (o.t === 'hold') { ob.need = 1; if (o.goalAt) ob.goal = A(o.goalAt); for (const g of o.spawn || []) this.spawnGroup(g); if (o.ring) this.foes().forEach((e, i, a) => { e.watch = 0.01 + (i / a.length - 0.5) * 4; }); }
    if (o.t === 'escort') { const e = this.npc(o.who); ob.e = e; ob.route = o.route.map(A); ob.leg = 0; if (e) { e.follow = false; e.route = true; } for (const g of o.spawn || []) this.spawnGroup(g); }
    if (o.limit) ob.limit = this.quick ? 999 : o.limit;
    if (o.hazard) this.hazard = { ...o.hazard, cd: o.hazard.first ?? o.hazard.every * 0.6, on: 0 };
    else this.hazard = null;
    return ob;
  }
  waveN(g) { const n = g[1] || 1; return this.quick ? Math.min(n, 2) : n; }
  spawnGroup(g) {
    const [type, , at, spread = 6, extra] = g, a = this.w.anchor(at), n = this.waveN(g);
    for (let i = 0; i < n; i++) {
      const ang = i / n * 6.283 + this.rand(), r = n === 1 ? 0 : spread * (0.4 + 0.6 * this.rand());
      this.spawn(type, a.x + Math.cos(ang) * r, a.z + Math.sin(ang) * r, { wave: true, yaw: Math.atan2(this.p.x - a.x, this.p.z - a.z), ...(extra || {}) });
    }
  }
  nextWave() {
    const ob = this.obj;
    if (ob.wave >= ob.waves.length) { if (ob.t === 'survive' && ob.waves.length) { ob.wave = 0; ob.need += ob.waves.reduce((s, w) => s + w.reduce((q, g) => q + this.waveN(g), 0), 0); } else return false; }
    for (const g of ob.waves[ob.wave]) this.spawnGroup(g);
    ob.wave++; this.emit('wave', { n: ob.wave, of: ob.waves.length });
    return true;
  }
  // A moment between waves.
  breathe(dt, gap) {
    const ob = this.obj; if (this.quick || ob.autoEnd || !gap) return true;
    ob.gap = (ob.gap || 0) + dt; if (ob.gap < gap) return false;
    ob.gap = 0; return true;
  }
  clearFoes() { this.ents = this.ents.filter(e => e.team !== 'foe' || e.keep); this.shots = []; this.drops = []; this.hazard = null; }
  complete() { const ob = this.obj; if (!ob || ob.done) return; ob.done = true; this.p.carry = null; this.p.firing = false; this.beam = null; this.emit('complete'); }
  fail(why) { const ob = this.obj; if (!ob || ob.done || ob.failed) return; ob.failed = why; this.emit('fail', { why }); }

  // ------------------------------------------------------------ main step
  step(dt, inp) {
    this.t += dt;
    const p = this.p;
    const edge = k => inp[k] && !this.prev[k];
    const pressed = { jump: edge('jump'), dodge: edge('dodge'), crouch: edge('crouch'), rally: edge('rally'), fire: edge('fire'), alt: edge('alt'), use: edge('use'), reload: edge('reload') };
    const released = { jump: !inp.jump && this.prev.jump, fire: !inp.fire && this.prev.fire };
    for (const k of ['jump', 'dodge', 'crouch', 'rally', 'fire', 'alt', 'use', 'reload']) this.prev[k] = inp[k];
    if (!p.dead) { this.move(dt, inp, pressed, released); this.combat(dt, inp, pressed, released); this.interact(dt, inp, pressed); }
    this.view = inp.yaw;
    this.updateEnts(dt);
    if (this.frozen) { for (const e of this.ents) if (e.team === 'foe' && e.alive) e.speed = 0; return; }
    this.updateShots(dt); this.updateDrops(dt); this.updateHazard(dt); this.updateObjective(dt, inp);
  }

  move(dt, inp, pr, rel) {
    const p = this.p, W = this.w, R = this.rules;
    const zone = W.zoneAt(p.x, p.z), ice = zone?.kind === 'ice';
    p.zone = zone?.kind || '';
    if (pr.crouch && !R.noCrouch) { p.crouch = !p.crouch; this.emit('crouch'); }
    let mx = inp.mx, mz = inp.mz; const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    // input is camera relative: mz forward
    const sy = Math.sin(inp.yaw), cy = Math.cos(inp.yaw);
    const wx = sy * mz - cy * mx, wz = cy * mz + sy * mx;
    const aiming = (inp.fire || inp.alt) && p.weapon.kind !== 'none' && p.weapon.kind !== 'melee';
    let sp = this.suit ? T.suitWalkMps : T.walkMps;
    p.sprint = inp.sprint && ml > 0.3 && !p.carry && !aiming && !R.noSprint;
    if (p.sprint) { sp = this.suit ? T.suitSprintMps : T.sprintMps; p.crouch = false; }
    if (p.crouch) sp = T.crouchMps; else if (p.carry) sp = T.carryMps * (this.suit ? 1.6 : 1); else if (aiming || p.block) sp = Math.min(sp, T.aimMps * (this.suit ? 1.3 : 1));
    if (zone?.kind === 'mud') sp *= T.mudSpeedMul;
    sp *= (R.speed || 1) * p.slow * (this.obj?.speed || 1);
    if (R.swim) sp = T.walkMps * 1.5 * (inp.sprint ? 1.5 : 1);

    // dodge
    p.dodgeCd -= dt;
    if (pr.dodge) { p.actQ = 'dodge'; p.actBuf = T.on.buffer ? T.actionBufferMs / 1000 : dt; }
    if (p.actQ === 'dodge' && p.actBuf > 0 && p.dodgeCd <= 0 && !p.carry && !R.noDodge) {
      const l = Math.hypot(wx, wz);
      p.dx = l > 0.1 ? wx / l : -Math.sin(p.yaw); p.dz = l > 0.1 ? wz / l : -Math.cos(p.yaw);
      p.dodgeT = T.dodgeS; p.dodgeCd = T.dodgeCooldownS; p.actQ = ''; p.crouch = false; p.draw = 0;
      this.setSt('dodge'); this.emit('dodge');
      if (this.shots.some(s => s.team === 'foe' && Math.hypot(s.x - p.x, s.z - p.z) < T.perfectDodgeM) || this.ents.some(e => e.team === 'foe' && e.st === 'wind' && e.d.ai === 'melee' && dist2(e, p) < 4)) { this.bonus += 25; this.emit('perfect'); p.dodgeCd *= 0.4; }
    } else if (pr.dodge && p.dodgeCd > 0) this.emit('deny');
    p.actBuf -= dt; if (p.actBuf <= 0) p.actQ = '';

    if (p.dodgeT > 0) {
      p.dodgeT -= dt; const k = T.dodgeMps * (0.5 + 0.5 * Math.max(0, p.dodgeT / T.dodgeS));
      p.vx = p.dx * k; p.vz = p.dz * k;
      if (p.dodgeT <= 0) { p.vx *= 0.4; p.vz *= 0.4; this.setSt('move'); }
    } else {
      const tx = wx * sp, tz = wz * sp;
      const moving = ml > 0.05, turning = moving && (tx * p.vx + tz * p.vz) < 0;
      let rate = Math.max(sp, 3) / (moving ? T.accelS : T.stopS) * (turning ? T.turnBoost : 1);
      if (!p.ground && !R.swim) rate *= moving ? T.airControl : 0.05;
      if (ice && p.ground) rate *= moving ? T.iceAccelMul : T.iceStopMul;
      const ex = tx - p.vx, ez = tz - p.vz, el = Math.hypot(ex, ez), m = rate * dt;
      if (el <= m) { p.vx = tx; p.vz = tz; } else { p.vx += ex / el * m; p.vz += ez / el * m; }
    }

    // jump
    const jh = (this.suit ? T.suitJumpHeightM : T.jumpHeightM) * (R.jump || 1), ja = (this.suit ? T.suitJumpApexS : T.jumpApexS) / Math.sqrt(Math.max(0.3, W.gravity));
    const g = 2 * jh / (ja * ja), v0 = 2 * jh / ja;
    if (R.swim) {
      const ty = clamp(p.y + (inp.jump ? 1 : 0) - (inp.crouch ? 1 : 0) + Math.sin(inp.pitch) * mz * 1.2, 1.5, R.swim);
      p.vy = damp(p.vy, (ty - p.y) * 5, 6, dt); p.y = clamp(p.y + p.vy * dt, 1.2, R.swim); p.ground = false;
    } else {
      p.coyote = p.ground ? (T.on.coyote ? T.coyoteMs / 1000 : 0) : p.coyote - dt;
      if (pr.jump) p.jumpBuf = T.on.buffer ? T.jumpBufferMs / 1000 : dt * 0.5; else p.jumpBuf -= dt;
      if (p.jumpBuf > 0 && (p.ground || p.coyote > 0) && !p.carry && !R.noJump) {
        p.vy = v0; p.ground = false; p.coyote = 0; p.jumpBuf = 0; p.crouch = false; p.jumping = true; this.emit('jump');
      }
      if (rel.jump && p.jumping && p.vy > 0) { p.vy *= T.jumpCutMul; p.jumping = false; }
      if (!p.ground) p.vy = Math.max(-T.maxFallMps, p.vy - g * (p.vy < 0 ? T.fallGravityMul : 1) * dt);
    }
    const ox = p.x, oz = p.z;
    p.x += p.vx * dt; p.z += p.vz * dt;
    W.collide(p, T.bodyRadiusM);
    for (const e of this.ents) if (e.alive && e.team === 'foe' && !e.d.hover && e.d.ai !== 'fly' && e.d.ai !== 'boss') {
      const dx = p.x - e.x, dz = p.z - e.z, m = e.r + 0.3, d = Math.hypot(dx, dz);
      if (d < m && d > 1e-4) { p.x += dx / d * (m - d); p.z += dz / d * (m - d); }
    }
    if (!R.swim) {
      const gy = W.height(p.x, p.z);
      if (p.ground) {
        if (gy < p.y - T.stepUpM) { p.ground = false; p.vy = 0; }
        else if (gy > p.y + T.stepUpM * 1.6) { p.x = ox; p.z = oz; }
        else p.y = gy;
      }
      if (!p.ground) {
        p.y += p.vy * dt;
        const g2 = W.height(p.x, p.z);
        if (p.y <= g2) { if (p.vy < -4) this.emit('land', { v: -p.vy }); p.y = g2; p.vy = 0; p.ground = true; p.jumping = false; }
      }
    }
    p.speed = Math.hypot(p.x - ox, p.z - oz) / dt;
    // facing
    const face = aiming || p.block || p.st === 'strike' || p.st === 'throw' || (inp.faceAim && p.weapon.kind !== 'none');
    if (p.dodgeT > 0) p.yaw = dampAngle(p.yaw, Math.atan2(p.dx, p.dz), 20, dt);
    else if (face && p.st !== 'strike') p.yaw = dampAngle(p.yaw, inp.yaw, 25, dt);
    else if (ml > 0.1 && p.st !== 'strike') p.yaw = dampAngle(p.yaw, Math.atan2(wx, wz), 12, dt);
    p.pitch = inp.pitch; p.aiming = aiming || (p.aimHold > 0);
    p.aimHold = (p.aimHold || 0) - dt;

    // vitals
    p.mercy -= dt; p.sinceHit += dt; p.rallyCd -= dt; p.buff -= dt; p.stT += dt;
    if (T.on.regen && p.sinceHit > T.regenDelayS && p.hp < T.regenCap) p.hp = Math.min(T.regenCap, p.hp + T.regenPerS * (this.regenMul || 1) * dt);
    if ((p.st === 'strike' && p.stT > 0.35) || (p.st === 'throw' && p.stT > 0.4) || (p.st === 'hurt' && p.stT > 0.25)) this.setSt('move');
    if (zone?.kind === 'hurt') this.hurt(zone.dps * dt, zone.why || 'Hazard', null, true);
    if (pr.rally) this.rally();
  }
  setSt(s) { const p = this.p; p.st = s; p.stT = 0; p.stN++; }

  rally() {
    const p = this.p;
    if (p.rallyCd > 0) { this.emit('deny'); return; }
    p.rallyCd = T.rallyCooldownS * (this.rallyMul || 1); this.applyRally(true); this.emit('rally', { x: p.x, y: p.y, z: p.z });
  }
  applyRally(own) { const p = this.p; if (p.dead) return; p.hp = Math.min(p.maxHp, p.hp + T.rallyHeal * (own ? 1 : 0.7)); p.buff = T.rallyBuffS; }

  hurt(dmg, cause, from, dot = false) {
    const p = this.p;
    if (p.dead || this.god || dmg <= 0) return 0;
    if (!dot) {
      if (p.dodgeT > 0 || (T.on.mercy && p.mercy > 0)) return 0;
      dmg *= this.diff.dmg * (1 + this.gap * 0.6) * this.ease;
      if (p.block && from) {
        const a = Math.abs(wrap(Math.atan2(from.x - p.x, from.z - p.z) - p.yaw));
        if (a < 1.6) {
          if (p.blockT < T.parryS) { this.emit('parry', { x: p.x, y: p.y + 1.2, z: p.z }); this.bonus += 20; if (from.d) { from.st = 'stun'; from.stT = 0; from.stunFor = T.parryStunS; from.chain = 0; from.pokes = 0; } return 0; }
          dmg *= T.blockMul; this.emit('block', { x: p.x, y: p.y + 1.2, z: p.z });
        }
      }
      if (T.on.mercy) p.mercy = T.mercyS * 0.5;
      if (T.on.lastStand && dmg >= p.hp && p.hp > T.lastStandHp) dmg = p.hp - 4;
    }
    p.hp -= dmg; p.sinceHit = 0; this.stats.taken += dmg;
    if (!dot) this.emit('hurt', { dmg, from: from && { x: from.x, z: from.z }, cause });
    if (p.hp <= 0) { p.hp = 0; p.dead = true; p.cause = cause; p.firing = false; this.beam = null; this.setSt('dead'); this.emit('dead', { cause }); }
    return dmg;
  }

  // ------------------------------------------------------------ aiming
  eye() { const p = this.p; return { x: p.x, y: p.y + (this.rules.swim ? 0.3 : p.crouch ? 1.0 : 1.5), z: p.z }; }
  center(e) { return { x: e.x, y: e.y + (e.d?.hover || e.d?.ai === 'fly' || e.d?.ai === 'boss' ? 0 : e.h * 0.55), z: e.z }; }
  aimRay(inp) {
    const o = inp.aimO || this.eye();
    const d = inp.aimD || { x: Math.sin(inp.yaw) * Math.cos(inp.pitch), y: Math.sin(inp.pitch), z: Math.cos(inp.yaw) * Math.cos(inp.pitch) };
    return { o, d };
  }
  // Nearest foe along a ray, with optional cone assist.
  pick(o, d, range, assistDeg = 0, allowHarmless = true) {
    let best = null, bt = range, soft = null, sa = assistDeg * DEG;
    const wall = this.w.raycast(o, d, range);
    for (const e of this.ents) {
      if (e.team !== 'foe' || !e.alive || e.d.capture) continue;
      const c = this.center(e), vx = c.x - o.x, vy = c.y - o.y, vz = c.z - o.z, t = vx * d.x + vy * d.y + vz * d.z;
      if (t < 0 || t > range) continue;
      const rad = e.r + T.hitPadM;
      // vertical capsule test
      const px = o.x + d.x * t - c.x, py = o.y + d.y * t - c.y, pz = o.z + d.z * t - c.z;
      const hh = e.d.hover || e.d.ai === 'fly' ? rad : Math.max(rad, e.h * 0.5);
      const q = Math.hypot(px, pz) / rad, qy = Math.abs(py) / hh;
      if (q < 1 && qy < 1 && t - e.r < wall + 0.5) { if (t < bt) { bt = t; best = e; } continue; }
      if (sa > 0 && (allowHarmless || !e.d.harmless) && !e.d.harmless) {
        const L = Math.hypot(vx, vy, vz), a = Math.acos(clamp(t / L, -1, 1)) - Math.atan(e.r / L);
        if (a < sa && this.w.sees(o, c)) { sa = a; soft = e; }
      }
    }
    const e = best || soft;
    if (e) return { e, pt: this.center(e), t: dist2(o, e) };
    return { e: null, pt: { x: o.x + d.x * wall, y: o.y + d.y * wall, z: o.z + d.z * wall }, t: wall, hit: wall < range };
  }
  assist(inp) { return T.on.assist ? (inp.assist ?? T.aimAssistDeg) : 0; }

  // ------------------------------------------------------------ weapons
  combat(dt, inp, pr, rel) {
    const p = this.p, w = p.weapon, mul = p.buff > 0 ? T.rallyBuffMul : 1;
    p.cd -= dt; p.altCd -= dt; p.comboT -= dt; if (p.comboT <= 0) p.combo = 0;
    this.beam = null; p.firing = false;
    const canAct = !p.carry && p.dodgeT <= 0 && w.kind !== 'none';
    if (p.nades < T.grenadeMax && (w.alt === 'grenade' || w.alt === 'rocket')) { p.nadeT += dt; if (p.nadeT > T.grenadeRegenS) { p.nadeT = 0; p.nades++; } }
    if (w.kind === 'beam') {
      p.lock -= dt;
      if (canAct && inp.fire && p.lock <= 0) {
        const { o, d } = this.aimRay(inp), h = this.pick(o, d, T.laserRangeM, this.assist(inp));
        p.firing = true; p.coolT = T.laserCoolDelayS; p.aimHold = 0.6;
        this.beam = { to: h.pt, hit: !!h.e || h.hit, color: w.color };
        if (h.e) this.damage(h.e, T.laserDps * (w.dps || 1) * mul * dt, 'beam');
        p.heat += T.laserHeatPerS * dt * (this.rules.cold ? 0.7 : 1);
        if (p.heat >= 1) { p.heat = 1; p.lock = T.overheatLockS; this.emit('overheat'); }
        if (pr.fire) { this.stats.shots++; if (h.e) this.stats.hits++; this.emit('fire', { w: 'beam' }); }
      } else {
        if (pr.fire && p.lock > 0) this.emit('deny');
        p.coolT -= dt; if (p.coolT <= 0) p.heat = Math.max(0, p.heat - T.laserCoolPerS * dt);
      }
    } else if (w.kind === 'gun') {
      if (p.reload > 0) { p.reload -= dt; if (p.reload <= 0) { p.ammo = p.mag; this.emit('reloaded'); } }
      else if ((pr.reload && p.ammo < p.mag) || p.ammo === 0) { p.reload = T.reloadS; this.emit('reload'); }
      else if (canAct && inp.fire && p.cd <= 0) {
        const { o, d } = this.aimRay(inp), h = this.pick(o, d, w.range, this.assist(inp) + (w.spread ? 4 : 0));
        p.cd = T[w.rate]; p.ammo--; p.aimHold = 0.8; this.stats.shots++;
        if (h.e) { this.stats.hits++; this.damage(h.e, T[w.dmg] * mul, 'shot'); }
        this.emit('shot', { to: h.pt, hit: !!h.e, color: w.color, w: p.wid });
      }
    } else if (w.kind === 'bow' || w.kind === 'throw') {
      const bow = w.kind === 'bow';
      if (canAct && inp.fire && p.cd <= 0) {
        if (bow && p.ammo <= 0) { if (pr.fire) { this.emit('deny'); this.emit('empty'); } }
        else { p.draw = Math.min(1, p.draw + dt / (bow ? T.bowDrawS : 0.25)); p.aimHold = 0.5; }
      }
      if (rel.fire && p.draw > 0 && canAct) {
        const { o, d } = this.aimRay(inp), h = this.pick(o, d, 70, this.assist(inp) + 3), e0 = this.eye();
        const sp = bow ? (this.rules.stasis ? T.stasisCapMps * 1.6 : 45) : 28;
        this.launch('arrow', 'me', e0, h.pt, sp, (bow ? T.bowDamage * (0.4 + 0.6 * p.draw) : T.spearDamage) * mul, { g: bow && this.rules.stasis ? 0 : this.rules.swim ? 0 : 3, target: h.e, kind2: bow ? 'arrow' : 'spear' });
        this.stats.shots++; if (bow) p.ammo--;
        p.cd = bow ? 0.25 : T.spearCooldownS; if (!bow) this.setSt('throw');
        this.emit('loose', { w: p.wid });
      }
      if (!inp.fire) p.draw = 0;
      if (bow && p.ammo <= 0 && p.cd < -0.4) { this.setWeapon('sword'); this.emit('swap', { w: 'sword' }); }
    }
    // melee: primary for blades, or a close strike when holding a bow with no target far
    const meleeW = w.kind === 'melee' ? w : null;
    if (meleeW) {
      const wasBlock = p.block;
      if (canAct && inp.alt && p.st === 'strike' && p.stT >= T.blockCancelS) { this.setSt('move'); p.actQ = ''; } // raising a guard cuts a strike's follow-through short
      p.block = canAct && inp.alt && p.st !== 'strike';
      p.blockT = p.block ? (wasBlock ? p.blockT + dt : 0) : 0;
      if (pr.fire && canAct) { p.actQ = 'strike'; p.actBuf = T.actionBufferMs / 1000 + 0.1; }
      if (canAct && !inp.alt && (p.actQ === 'strike' || (inp.fire && inp.autoRepeat)) && p.cd <= 0) { p.actQ = ''; this.strike(meleeW, inp, mul); }
    } else p.block = false;

    // secondary
    if (canAct && pr.alt) {
      if (w.alt === 'grenade' || w.alt === 'rocket') {
        if (p.altCd > 0 || p.nades <= 0) this.emit('deny');
        else {
          const rk = w.alt === 'rocket', { o, d } = this.aimRay(inp), h = this.pick(o, d, rk ? 120 : 60, this.assist(inp) + 4), e0 = this.eye();
          let to = h.pt;
          if (!h.e && !rk) { const L = Math.hypot(to.x - e0.x, to.z - e0.z); if (L > 45) { const k = 45 / L; to = { x: e0.x + (to.x - e0.x) * k, z: e0.z + (to.z - e0.z) * k }; to.y = this.w.height(to.x, to.z); } }
          p.nades--; p.altCd = rk ? T.rocketCooldownS : T.grenadeCooldownS; p.aimHold = 0.8;
          if (rk) this.launch('rocket', 'me', e0, to, T.rocketSpeedMps, T.rocketDamage * mul, { splash: T.rocketRadiusM });
          else this.lob('grenade', 'me', e0, to, T.grenadeSpeedMps, T.grenadeDamage * mul, T.grenadeRadiusM);
          this.emit('launch', { w: w.alt });
        }
      } else if (w.kind === 'bow') { this.stash = p.ammo; this.setWeapon('sword'); this.emit('swap', { w: 'sword' }); }
      else if (w.kind === 'gun' && p.cd <= 0) { /* bash */ const near = this.nearestFoe(p, 2.5); if (near) { this.damage(near, 30, 'melee'); p.cd = 0.5; this.setSt('strike'); this.emit('swing'); } }
    }
    if (pr.reload && p.wid === 'sword' && this.stash > 0) { const a = this.stash; this.stash = 0; this.setWeapon('bow'); p.ammo = a; this.emit('swap', { w: 'bow' }); }
  }
  nearestFoe(from, max, yaw, arc = 7, spread) {
    let best = null, bs = 1e9;
    for (const e of this.ents) {
      if (e.team !== 'foe' || !e.alive || e.d.capture || e.d.harmless) continue;
      const d = dist2(e, from) - e.r; if (d > max) continue;
      const a = yaw === undefined ? 0 : Math.abs(wrap(Math.atan2(e.x - from.x, e.z - from.z) - yaw));
      if (a > arc) continue;
      const s = d + a * 2 + (spread === undefined ? 0 : ((e.id * 7 + spread * 13) % 5) * 4); if (s < bs) { bs = s; best = e; }
    }
    return best;
  }
  strike(w, inp, mul) {
    const p = this.p, ml = Math.hypot(inp.mx, inp.mz);
    let yaw = inp.yaw;
    if (ml > 0.2) { const sy = Math.sin(inp.yaw), cy = Math.cos(inp.yaw); yaw = Math.atan2(sy * inp.mz - cy * inp.mx, cy * inp.mz + sy * inp.mx); }
    const tgt = this.nearestFoe(p, T.meleeRangeM + T.meleeLungeM, yaw, 1.2) || this.nearestFoe(p, T.meleeRangeM, yaw, 3.2);
    if (tgt) {
      yaw = Math.atan2(tgt.x - p.x, tgt.z - p.z);
      const gap = dist2(tgt, p) - tgt.r - 1.2;
      if (gap > 0) { const k = Math.min(gap, T.meleeLungeM); p.x += Math.sin(yaw) * k; p.z += Math.cos(yaw) * k; this.w.collide(p, T.bodyRadiusM); }
    }
    p.yaw = yaw; p.cd = T.meleeIntervalS; p.comboT = T.comboResetS; p.block = false;
    const fin = p.combo % 3 === 2; p.combo++;
    this.setSt('strike'); p.stN = p.combo - 1;
    if (fin) p.cd *= 1.4;
    this.emit('swing', { fin });
    let any = false, blocked = false;
    for (const e of this.ents) {
      if (e.team !== 'foe' || !e.alive || e.d.capture) continue;
      if (dist2(e, p) - e.r > T.meleeRangeM) continue;
      if (Math.abs(wrap(Math.atan2(e.x - p.x, e.z - p.z) - yaw)) > T.meleeArcDeg * DEG / 2 && e !== tgt) continue;
      any = true;
      const open = !e.d.guard || e.st === 'stun' || e.st === 'swing';
      if (!open) { this.emit('block', this.center(e)); blocked = true; }
      const kb = (fin ? 1.6 : 0.5) * (open ? (e.d.duel ? 0.4 : 1) : 0.3);
      if (e.d.speed) {
        e.x += Math.sin(yaw) * kb; e.z += Math.cos(yaw) * kb;
        if (e.st === 'wind' && !e.d.duel && (fin || (!e.d.guard && this.rand() < 0.3))) { e.st = 'stun'; e.stT = 0.3; e.stunFor = T.stunS; }
        // hammering a duelist's guard invites an answer
        if (e.d.duel && !open && e.st !== 'wind' && ++e.pokes >= T.riposteHits) { e.pokes = 0; e.cd = 0; e.back = 0; }
      }
      this.damage(e, T.meleeDamage * mul * (fin ? T.finisherMul : 1) * (open ? 1 : e.d.guard), 'melee');
    }
    if (any) this.emit('impact', { fin, blocked });
  }

  launch(kind, team, from, to, speed, dmg, o = {}) {
    const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, L = Math.hypot(dx, dy, dz) || 1, t = L / speed, g = o.g || 0;
    const s = { kind, team, x: from.x, y: from.y, z: from.z, vx: dx / t, vy: dy / t + 0.5 * g * t, vz: dz / t, g, dmg, life: o.life || Math.max(1.5, t + 1), ...o };
    this.shots.push(s); return s;
  }
  lob(kind, team, from, to, speed, dmg, splash, o = {}) {
    const L = Math.hypot(to.x - from.x, to.z - from.z), t = clamp(L / speed, 0.45, 1.8), g = 14;
    const s = { kind, team, x: from.x, y: from.y, z: from.z, vx: (to.x - from.x) / t, vy: (to.y - from.y) / t + 0.5 * g * t, vz: (to.z - from.z) / t, g, dmg, splash, life: t + 2, ...o };
    this.shots.push(s);
    if (team === 'foe') this.zones.push({ x: to.x, z: to.z, r: splash, t, T: t });
    return s;
  }

  damage(e, dmg, how, by = 'me') {
    if (!e.alive || e.d.capture) return;
    if (e.d.weak === 'blast' && how !== 'blast') dmg *= how === 'beam' ? 0.25 : 0.4;
    if (e.shield > 0) { e.shield -= dmg; return; }
    if (e.d.ai === 'boss') { // thick hide, until it commits
      const open = e.st === 'wind' || e.st === 'charge' || e.st === 'reel';
      dmg *= open ? T.bossOpenMul : T.bossHideMul;
      if (by === 'me') this.emit(open ? 'weak' : 'glance', this.center(e));
    }
    if (this.obj?.t === 'hold' && e.d.harmless && by === 'me') { this.obj.broke = (this.obj.broke || 0) + dmg; }
    if (by === 'me' && this.obj && e.d.harmless) this.obj.joined = (this.obj.joined || 0) + dmg;
    e.hp -= dmg; e.hitT = 0.15; e.aggro = true;
    if (how !== 'beam' || this.rand() < 0.15) this.emit('hit', { id: e.id, ...this.center(e), how, by, foe: e.type });
    if (e.hp <= 0) this.kill(e, how, by);
  }
  kill(e, how, by = 'me') {
    if (!e.alive) return;
    e.alive = false; e.hp = 0; e.st = 'dead'; e.stT = 0;
    if (by === 'me') this.kills++;
    this.lastKill = this.t;
    if (e.wave && this.obj) this.obj.n++;
    this.emit('kill', { id: e.id, ...this.center(e), how, by, foe: e.type, big: !!e.d.big || e.d.hp > 250, flesh: !e.d.body.startsWith('prop:'), last: !this.hostiles().length });
    if (!e.d.harmless && e.d.ai !== 'static' && e.d.ai !== 'fly' && (this.rand() < 0.3 || (this.p.hp < 40 && this.rand() < 0.6))) this.drops.push({ x: e.x, y: this.w.height(e.x, e.z) + 0.6, z: e.z, kind: 'heal', t: 0 });
    if (this.rules.stasis && this.rand() < 0.35) this.drops.push({ x: e.x, y: e.y + 0.6, z: e.z, kind: 'ammo', t: 0 });
  }
  explode(s) {
    this.emit('boom', { x: s.x, y: s.y, z: s.z, r: s.splash, team: s.team });
    if (s.team === 'me') {
      for (const e of this.ents) if (e.team === 'foe' && e.alive && !e.d.capture) {
        const c = this.center(e), d = Math.max(0, Math.hypot(c.x - s.x, (c.y - s.y) * 0.6, c.z - s.z) - e.r);
        if (d < s.splash) this.damage(e, s.dmg * (1 - 0.6 * d / s.splash) * (e.d.weak === 'blast' || e.d.ai === 'turret' ? 1 : T.blastInfantryMul), 'blast');
      }
    } else {
      const d = Math.hypot(this.p.x - s.x, this.p.z - s.z);
      if (d < s.splash && this.p.y - s.y < 4) this.hurt(s.dmg * (1 - 0.5 * d / s.splash), s.cause || 'Blast', s);
    }
  }
  updateShots(dt) {
    const p = this.p;
    for (const z of this.zones) z.t -= dt;
    this.zones = this.zones.filter(z => z.t > 0);
    for (const s of this.shots) {
      s.life -= dt; s.vy -= s.g * dt;
      if (s.target?.alive && s.team === 'me' && !s.g) { // gentle homing keeps slow arrows fair
        const c = this.center(s.target), sp = Math.hypot(s.vx, s.vy, s.vz), dx = c.x - s.x, dy = c.y - s.y, dz = c.z - s.z, L = Math.hypot(dx, dy, dz) || 1;
        s.vx = damp(s.vx, dx / L * sp, 6, dt); s.vy = damp(s.vy, dy / L * sp, 6, dt); s.vz = damp(s.vz, dz / L * sp, 6, dt);
      }
      const n = Math.ceil(Math.hypot(s.vx, s.vy, s.vz) * dt / 0.5) || 1, h = dt / n;
      for (let i = 0; i < n && !s.dead; i++) {
        s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h;
        if (s.follow) s.y = this.w.height(s.x, s.z) + s.follow;
        let hit = false;
        if (s.team === 'me') {
          for (const e of this.ents) {
            if (e.team !== 'foe' || !e.alive || e.d.capture) continue;
            const c = this.center(e);
            if (Math.hypot(c.x - s.x, c.z - s.z) < e.r + 0.4 && Math.abs(c.y - s.y) < Math.max(e.h * 0.6, e.r) + 0.3) { hit = true; if (!s.splash) { this.stats.hits++; this.damage(e, s.dmg, 'arrow'); } break; }
          }
        } else if (!s.miss || s.splash) {
          const ph = p.crouch ? 1.1 : 1.8;
          if (!s.splash && Math.hypot(p.x - s.x, p.z - s.z) < T.hurtRadiusM + (s.rad || 0.15) && s.y > p.y - 0.2 && s.y < p.y + ph) { hit = true; this.hurt(s.dmg, s.cause, s.src || s); }
        }
        if (!hit && s.kind === 'bubble' && Math.hypot(p.x - s.x, p.z - s.z) < 0.9 && !p.crouch && Math.abs(s.y - (p.y + 1.5)) < 0.8) { hit = true; this.hurt(s.dmg, 'Caught by a bubble', s); }
        const col = !hit && s.kind !== 'bubble' && this.w.inside(s.x, s.z);
        if (hit || s.y < this.w.height(s.x, s.z) || (col && !col.pass && s.y < (col.y0 ??= this.w.ground(col.x, col.z)) + col.h)) {
          s.dead = true;
          if (s.splash) this.explode(s); else if (!hit) this.emit('spark', { x: s.x, y: s.y, z: s.z, kind: s.kind, color: s.color });
        }
      }
      if (s.life <= 0 && !s.dead) { s.dead = true; if (s.splash) this.explode(s); }
    }
    this.shots = this.shots.filter(s => !s.dead);
  }
  updateDrops(dt) {
    const p = this.p;
    for (const d of this.drops) {
      d.t += dt; const L = Math.hypot(d.x - p.x, d.z - p.z);
      if (L < T.pickupRadiusM * 2 && !p.dead) { const k = Math.min(1, dt * (4 + d.t)); d.x = lerp(d.x, p.x, k); d.z = lerp(d.z, p.z, k); d.y = lerp(d.y, p.y + 1, k); }
      if (L < 1) {
        d.got = true;
        if (d.kind === 'heal') p.hp = Math.min(p.maxHp, p.hp + T.pickupHeal);
        else if (p.wid === 'bow') p.ammo = Math.min(T.bowAmmo, p.ammo + 5); else this.stash = (this.stash || 0) + 5;
        this.emit('pickup', { kind: d.kind });
      }
    }
    this.drops = this.drops.filter(d => !d.got && d.t < 25);
  }

  // Periodic area hazard: bubbles from the Flower, dart volleys, quakes.
  updateHazard(dt) {
    const H = this.hazard, p = this.p; if (!H || p.dead) return;
    H.cd -= dt;
    if (H.cd < 1.2 && !H.warned) { H.warned = true; this.emit('warn', { kind: H.kind }); }
    if (H.cd > 0) return;
    H.cd = H.every; H.warned = false;
    if (H.kind === 'bubbles') {
      const a = this.w.anchor(H.from), base = Math.atan2(p.x - a.x, p.z - a.z), far = Math.hypot(p.x - a.x, p.z - a.z);
      // a wall of bubbles that reaches the player about two and a half seconds after it is loosed
      const r0 = Math.max(12, far - 45), step = 3.2 / Math.max(30, far);
      for (let i = -8; i <= 8; i++) {
        const ang = base + i * step, sx = a.x + Math.sin(ang) * r0, sz = a.z + Math.cos(ang) * r0;
        this.shots.push({ kind: 'bubble', team: 'none', x: sx, y: this.w.height(sx, sz) + 1.75, z: sz, vx: Math.sin(ang) * 18, vy: 0, vz: Math.cos(ang) * 18, g: 0, dmg: 25, life: 6, follow: 1.75 });
      }
      this.emit('hazard', { kind: H.kind });
    } else if (H.kind === 'darts') {
      for (let i = 0; i < 6; i++) {
        const tx = p.x + this.rand.range(-7, 7) * (i ? 1 : 0), tz = p.z + this.rand.range(-7, 7) * (i ? 1 : 0), ty = this.w.height(tx, tz);
        this.lob('volley', 'foe', { x: tx + 14, y: ty + 22, z: tz + 6 }, { x: tx, y: ty, z: tz }, 12, 14, 2.6, { cause: 'Dart volley' });
      }
      this.emit('hazard', { kind: H.kind });
    } else if (H.kind === 'quake' || H.kind === 'shells') {
      for (let i = 0; i < 5; i++) {
        const tx = p.x + (i ? this.rand.range(-14, 14) : p.vx), tz = p.z + (i ? this.rand.range(-14, 14) : p.vz), ty = this.w.height(tx, tz);
        this.lob('shell', 'foe', { x: tx + 10, y: ty + 40, z: tz }, { x: tx, y: ty, z: tz }, 8, 18, 4, { cause: H.why || 'Barrage' });
      }
      this.emit('hazard', { kind: H.kind });
    }
  }

  // ------------------------------------------------------------ actors
  steer(e, tx, tz, sp, dt, stop = 0.3) {
    const dx = tx - e.x, dz = tz - e.z, d = Math.hypot(dx, dz);
    if (d <= stop) { e.speed = damp(e.speed, 0, 10, dt); return true; }
    const want = Math.min(sp, d * 3 + 0.5);
    e.speed = approach(e.speed, want, 14 * dt);
    let hx = dx / d, hz = dz / d;
    // feel ahead for obstacles
    if (this.w.cols.length && this.w.inside(e.x + hx * 1.5, e.z + hz * 1.5, e.r * 0.8)) {
      for (const a of [0.6, -0.6, 1.1, -1.1, 1.6, -1.6]) {
        const b = a * (e.side || 1), c = Math.cos(b), s = Math.sin(b), nx = hx * c - hz * s, nz = hx * s + hz * c;
        if (!this.w.inside(e.x + nx * 1.5, e.z + nz * 1.5, e.r * 0.8)) { hx = nx; hz = nz; e.side = Math.sign(b); break; }
      }
    }
    const st = Math.min(d, e.speed * dt);
    e.x += hx * st; e.z += hz * st;
    this.w.collide(e, Math.min(e.r, 0.6));
    e.y = this.w.height(e.x, e.z);
    e.yaw = dampAngle(e.yaw, Math.atan2(hx, hz), 8, dt);
    return false;
  }
  face(e, t, dt, k = 8) { e.yaw = dampAngle(e.yaw, Math.atan2(t.x - e.x, t.z - e.z), k, dt); }

  updateEnts(dt) {
    const p = this.p;
    let ranged = 0, melee = 0;
    for (const e of this.ents) if (e.alive && e.team === 'foe' && (e.st === 'wind' || e.st === 'swing')) e.d.ai === 'melee' ? melee++ : ranged++;
    const low = p.hp < 30;
    const maxR = !T.on.tokens ? 99 : low ? T.hurtTokens + 1 : Math.max(1, T.attackTokens + this.diff.tokens + (this.gap > 0.2 ? 1 : 0));
    const maxM = !T.on.tokens ? 99 : low ? 1 : T.meleeTokens;
    let squad = 0; for (const e of this.ents) if (e.fights) squad++;
    this.squadK = Math.min(1, T.squadDps / (T.allyDps * Math.max(1, squad)));
    for (const e of this.ents) {
      e.stT += dt; if (e.hitT > 0) e.hitT -= dt;
      if (e.team === 'ally') { this.updateAlly(e, dt); continue; }
      if (!e.alive || this.frozen) continue;
      const d = e.d, dist = dist2(e, p); e.cd -= dt;
      const sp = (d.speed || 0) * (1 + this.gap * 0.3) * (e.pace || 1);
      const idle = () => { e.speed = damp(e.speed, 0, 10, dt); };
      switch (d.ai) {
        case 'static': break;
        case 'fly': {
          e.vy -= 9 * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
          if (e.y < this.w.height(e.x, e.z)) { e.alive = false; e.gone = true; if (e.wave && this.obj) this.obj.missed = (this.obj.missed || 0) + 1; }
          break;
        }
        case 'graze': {
          if (e.aggro && !e.calm) { const a = Math.atan2(e.x - p.x, e.z - p.z); this.steer(e, e.x + Math.sin(a) * 5, e.z + Math.cos(a) * 5, 4, dt); e.st = 'move'; break; }
          if (e.watch) { // gather around the player
            const a = e.watch, R = e.ring || 6, tx = p.x + Math.sin(a) * R, tz = p.z + Math.cos(a) * R;
            if (this.steer(e, tx, tz, dist > 20 ? 5 : 2.2, dt, 1.2)) { e.st = 'sit'; this.face(e, p, dt, 3); } else e.st = 'move';
            break;
          }
          if (!e.goal || e.stT > 8) { e.goal = { x: e.home.x + this.rand.range(-6, 6), z: e.home.z + this.rand.range(-6, 6) }; e.stT = 0; }
          e.st = this.steer(e, e.goal.x, e.goal.z, sp, dt, 0.5) ? 'graze' : 'move';
          break;
        }
        case 'flee': {
          if (e.frozen) { idle(); break; }
          if (e.burst > 0) { e.burst -= dt; if (e.burst <= 0) e.pace = 0.85; }
          if (e.to) { const g = this.w.anchor(e.to); if (this.steer(e, g.x, g.z, sp, dt, 2)) { e.alive = false; e.gone = true; if (e.wave && this.obj) this.obj.n++; this.emit('escaped', { id: e.id }); } break; }
          if (dist < 22 || e.aggro) {
            let a = Math.atan2(e.x - p.x, e.z - p.z) + Math.sin(this.t * 0.7 + e.id) * 0.8;
            const hx = e.home.x - e.x, hz = e.home.z - e.z, hd = Math.hypot(hx, hz), lim = e.leash || 25;
            if (hd > lim) a = Math.atan2(hx, hz) + 1.0 * e.strafe;
            this.steer(e, e.x + Math.sin(a) * 6, e.z + Math.cos(a) * 6, sp, dt);
          } else idle();
          break;
        }
        case 'boss': this.updateBoss(e, dt, dist); break;
        default: {
          if (p.dead || e.frozen || this.hold) { idle(); if (e.st === 'wind') e.st = 'idle'; break; }
          const isM = d.ai === 'melee';
          if (e.st === 'stun') { idle(); if (e.stT > e.stunFor) { e.st = 'idle'; e.cd = 0.6; if (d.duel) e.back = T.duelBackS; } break; }
          if (e.st === 'wind') {
            idle(); if (e.stT < (e.wind - 0.2) || isM) this.face(e, p, dt, 10);
            if (d.hover) this.hover(e, dt, 0.3);
            if (e.stT >= e.wind) {
              if (isM) { e.st = 'swing'; e.stT = 0; if (dist < 2.6 + e.r) this.hurt(d.dmg, d.name, e); this.emit('eswing', { x: e.x, y: e.y, z: e.z }); }
              else { this.enemyFire(e); e.st = 'idle'; e.stT = 0; }
              e.cd = d.rate * this.rand.range(0.8, 1.3) / (1 + this.gap * 0.4);
            }
            break;
          }
          if (e.st === 'swing') {
            idle();
            if (e.chain > 0) { if (e.stT > 0.3) { e.chain--; e.st = 'wind'; e.stT = 0; e.wind = T.meleeWindupS * 0.85; this.emit('windup', { id: e.id, x: e.x, y: e.y + 1, z: e.z, melee: true }); } }
            else if (e.stT > (d.duel ? T.duelRecoverS : T.recoverS)) { e.st = 'idle'; e.stT = 0; if (d.duel) { e.back = T.duelBackS; e.cd = Math.max(e.cd, T.duelBackS + 0.2); } }
            break;
          }
          const aware = e.aggro || e.wave || dist < T.enemySightM;
          if (!aware) { idle(); break; }
          const c = this.center(e), eye = this.eye();
          e.losT = (e.losT || 0) - dt; if (e.losT <= 0) { e.los = this.w.sees(c, eye); e.losT = 0.3 + this.rand() * 0.2; }
          // shooters out of view hold off for a while, so the player can turn to face them
          const hidden = T.on.offscreen && !isM && Math.abs(wrap(Math.atan2(e.x - p.x, e.z - p.z) - this.view)) > T.offscreenDeg * DEG;
          e.unseen = hidden ? e.unseen + dt : 0;
          const ready = e.cd <= 0 && !e.passive && (isM ? melee < maxM : ranged < maxR) && (!hidden || e.unseen > T.offscreenHoldS);
          const begin = () => { e.st = 'wind'; e.stT = 0; e.wind = d.wind || (isM ? T.meleeWindupS : T.windupS); e.unseen = 0; isM ? melee++ : ranged++; if (d.duel) { e.pokes = 0; e.chain = e.hp < e.maxHp * 0.6 || this.rand() < 0.4 ? T.duelCombo - 1 : 0; } this.emit('windup', { id: e.id, x: c.x, y: c.y, z: c.z, melee: isM, snipe: !!d.snipe }); };
          if (isM) {
            if (e.back > 0) { e.back -= dt; const a = Math.atan2(e.x - p.x, e.z - p.z) + 0.5 * e.strafe; this.steer(e, p.x + Math.sin(a) * 4.5, p.z + Math.cos(a) * 4.5, sp * 0.8, dt); this.face(e, p, dt, 12); }
            else if (dist > 1.8 + e.r) {
              if (melee >= maxM && dist < 6) { const a = Math.atan2(e.x - p.x, e.z - p.z) + 0.5 * e.strafe; this.steer(e, p.x + Math.sin(a) * 5, p.z + Math.cos(a) * 5, sp * 0.4, dt); this.face(e, p, dt); }
              else this.steer(e, p.x, p.z, sp, dt, 1.5);
            } else { idle(); this.face(e, p, dt, 12); if (ready) begin(); }
          } else if (d.ai === 'turret') {
            this.face(e, p, dt, 3);
            if (ready && dist < d.range && e.los) begin();
          } else if (d.ai === 'strafe') {
            this.hover(e, dt, 1); this.face(e, p, dt, 5);
            if (ready && dist < d.range && e.los) begin();
          } else {
            const keep = d.keep || 15;
            if (dist > keep * 1.3 || !e.los) this.steer(e, p.x, p.z, sp, dt, 3);
            else {
              if (this.rand() < dt * 0.5) e.strafe = -e.strafe;
              const a = Math.atan2(e.x - p.x, e.z - p.z) + 0.35 * e.strafe, R = Math.max(dist, keep * 0.7);
              this.steer(e, p.x + Math.sin(a) * R, p.z + Math.cos(a) * R, sp * 0.45, dt); this.face(e, p, dt);
            }
            if (ready && dist < d.range && e.los) begin();
          }
        }
      }
    }
    // keep bodies apart
    const L = this.ents;
    for (let i = 0; i < L.length; i++) {
      const a = L[i]; if (!a.alive || a.fixed || a.st === 'lie' || a.st === 'down' || (a.d && !a.d.speed) || a.d?.ai === 'boss') continue;
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j]; if (!b.alive || b.fixed || b.st === 'lie' || b.st === 'down' || (b.d && !b.d.speed) || b.d?.ai === 'boss') continue;
        const dx = b.x - a.x, dz = b.z - a.z, m = a.r + b.r; if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
        const d = Math.hypot(dx, dz) || 0.01; if (d >= m) continue;
        const k = (m - d) / d * 0.5; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k;
      }
    }
    if (L.length > 60 || this.t % 2 < dt) this.ents = L.filter(e => !e.gone && (e.alive || e.stT < 12 || e.keep));
  }
  hover(e, dt, k) {
    const p = this.p; e.orb = (e.orb ?? Math.atan2(e.x - p.x, e.z - p.z)) + dt * 0.25 * e.strafe * k;
    const R = 16 + (e.id % 3) * 4, tx = p.x + Math.sin(e.orb) * R, tz = p.z + Math.cos(e.orb) * R;
    const [x0, z0, x1, z1] = this.w.bounds;
    const dx = clamp(tx, x0, x1) - e.x, dz = clamp(tz, z0, z1) - e.z, d = Math.hypot(dx, dz) || 1, s = Math.min(d, e.d.speed * k * dt);
    e.x += dx / d * s; e.z += dz / d * s; e.speed = s / dt;
    e.y = damp(e.y, this.w.height(e.x, e.z) + e.d.hover + Math.sin(this.t + e.id) * 0.8, 2, dt);
  }
  enemyFire(e) {
    const p = this.p, d = e.d, c = this.center(e);
    const from = { x: c.x + Math.sin(e.yaw) * (e.r + 0.3), y: c.y + (d.hover ? 0 : d.big ? e.h * 0.3 : 0.3), z: c.z + Math.cos(e.yaw) * (e.r + 0.3) };
    const miss = T.on.firstMiss && (this.firstMiss ??= T.firstShotsMiss) > 0 && !d.snipe;
    if (this.firstMiss > 0) this.firstMiss--;
    e.shots++;
    const sp = d.dart ? T.stasisCapMps : T.enemyBoltMps * (1 + this.gap * 0.5) * (d.snipe ? 2 : 1);
    const dist = dist2(e, p), lead = d.snipe ? 0.8 : 0.4;
    const to = { x: p.x + p.vx * dist / sp * lead, y: p.y + (p.crouch ? 0.7 : 1.2), z: p.z + p.vz * dist / sp * lead };
    if (d.lob) { this.lob('shell', 'foe', from, { x: to.x, y: this.w.height(to.x, to.z), z: to.z }, 22, d.dmg, 4, { cause: d.name }); this.emit('efire', { ...from, color: d.bolt, id: e.id }); return; }
    const err = Math.tan(T.enemySpreadDeg * DEG) * dist * (d.snipe ? 0.2 : 1) + (miss ? 1.5 : 0);
    const a = this.rand() * 6.28, r = miss ? err : err * this.rand();
    to.x += Math.cos(e.yaw) * Math.cos(a) * r; to.z -= Math.sin(e.yaw) * Math.cos(a) * r; to.y += Math.sin(a) * r * 0.5;
    this.launch(d.dart ? 'dart' : 'bolt', 'foe', from, to, sp, d.dmg, { color: d.bolt, cause: d.name, src: e, miss, life: dist / sp + 0.6 });
    this.emit('efire', { ...from, color: d.bolt, id: e.id, dart: !!d.dart });
  }
  // Circle, wind up, charge, then hang exposed. Wounded, it charges twice.
  updateBoss(e, dt, dist) {
    const p = this.p, d = e.d, top = (this.rules.swim || 14) - 1, [x0, z0, x1, z1] = this.w.bounds;
    const rage = e.hp < e.maxHp * T.bossRageAt;
    if (rage && !e.raged) { e.raged = true; this.emit('rage', { x: e.x, y: e.y, z: e.z }); }
    let sp = d.speed * (rage ? 1.25 : 1);
    const wind = w => { e.st = 'wind'; e.stT = 0; e.wind = w; this.emit('windup', { id: e.id, x: e.x, y: e.y, z: e.z, boss: true }); };
    const aim = () => { const dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z, L = Math.hypot(dx, dy, dz) || 1; return [dx / L, dy / L, dz / L, L]; };
    if (e.st === 'idle' || e.st === 'circle') {
      e.st = 'circle'; e.orb = (e.orb ?? 0) + dt * (rage ? 0.45 : 0.35);
      const tx = clamp(p.x + Math.sin(e.orb) * 22, x0 + 6, x1 - 6), tz = clamp(p.z + Math.cos(e.orb) * 22, z0 + 6, z1 - 6);
      this.swimTo(e, tx, clamp(p.y + 1, 3, top), tz, sp, dt, 1.8);
      if (e.cd <= 0 && !p.dead && !this.hold) { e.chain = rage ? 1 : 0; wind(1.3); }
    } else if (e.st === 'wind') {
      this.swimTo(e, p.x, p.y, p.z, 2, dt, 4);
      if (e.stT > e.wind) { e.st = 'charge'; e.stT = 0; [e.cx, e.cy, e.cz] = aim(); e.bit = false; e.past = 0; this.emit('charge', { x: e.x, y: e.y, z: e.z }); }
    } else if (e.st === 'charge') {
      sp = T.bossChargeMps; e.speed = sp;
      const [ax, ay, az, L] = aim(), ahead = ax * e.cx + ay * e.cy + az * e.cz;
      if (ahead > 0.7 && L > 9 && !e.past) { // it tracks a little until the last moment
        const k = Math.min(1, T.bossTurnPerS * dt * 3); e.cx += (ax - e.cx) * k; e.cy += (ay - e.cy) * k; e.cz += (az - e.cz) * k;
        const n = Math.hypot(e.cx, e.cy, e.cz) || 1; e.cx /= n; e.cy /= n; e.cz /= n;
      }
      if (ahead < 0 || e.past) e.past += dt;
      e.yaw = Math.atan2(e.cx, e.cz); e.pitch = clamp(e.cy, -0.5, 0.5);
      e.x += e.cx * sp * dt; e.y = clamp(e.y + e.cy * sp * dt, 2, top); e.z += e.cz * sp * dt;
      if (!e.bit && Math.hypot(p.x - e.x, p.y - e.y, p.z - e.z) < 3.6) { e.bit = true; if (!this.hurt(d.dmg, 'The shark', e) && p.dodgeT > 0) { this.bonus += 25; this.emit('perfect'); } }
      const out = e.x < x0 + 3 || e.x > x1 - 3 || e.z < z0 + 3 || e.z > z1 - 3;
      if (e.stT > 2.2 || e.past > 0.6 || out) {
        e.x = clamp(e.x, x0 + 3, x1 - 3); e.z = clamp(e.z, z0 + 3, z1 - 3);
        if (e.chain > 0 && !p.dead) { e.chain--; wind(1.0); } else { e.st = 'reel'; e.stT = 0; }
      }
    } else if (e.st === 'reel') {
      this.swimTo(e, e.x + Math.sin(e.yaw + 0.8) * 5, clamp(p.y, 3, top), e.z + Math.cos(e.yaw + 0.8) * 5, 2.5, dt, 1.2);
      e.x = clamp(e.x, x0 + 3, x1 - 3); e.z = clamp(e.z, z0 + 3, z1 - 3);
      if (e.stT > T.bossRecoverS) { e.st = 'circle'; e.stT = 0; e.cd = d.rate * (rage ? 0.7 : 1); e.orb = Math.atan2(e.x - p.x, e.z - p.z); }
    }
  }
  swimTo(e, tx, ty, tz, sp, dt, turn) {
    const want = Math.atan2(tx - e.x, tz - e.z), da = wrap(want - e.yaw);
    e.bend = clamp(da, -1, 1); e.yaw += clamp(da, -turn * dt, turn * dt);
    e.speed = damp(e.speed, sp, 3, dt);
    e.x += Math.sin(e.yaw) * e.speed * dt; e.z += Math.cos(e.yaw) * e.speed * dt;
    const dy = ty - e.y; e.y += clamp(dy, -1, 1) * Math.min(3, Math.abs(dy) * 2) * dt; e.pitch = clamp(dy * 0.1, -0.5, 0.5);
  }

  updateAlly(e, dt) {
    const p = this.p;
    if (e.fixed || e.st === 'dead' || e.st === 'lie' || e.st === 'down') { e.speed = 0; return; }
    e.cd -= dt;
    let tgt = null;
    if (e.fights && !this.hold) {
      e.scan = (e.scan || 0) - dt;
      if (e.scan <= 0) { e.scan = 0.5; e.tgt = this.nearestFoe(e, e.melee ? 25 : 50, undefined, 7, e.slot); if (e.tgt && (e.tgt.d.ai === 'static' || e.tgt.d.ai === 'fly' || e.tgt.d.spare)) e.tgt = null; }
      tgt = e.tgt?.alive ? e.tgt : null;
    }
    e.aim = !!tgt && !e.melee;
    let moving = false;
    if (e.goto) {
      if (this.steer(e, e.goto.x, e.goto.z, e.pace || 4, dt, 0.4)) { if (e.goto.yaw !== undefined) e.rest = e.goto.yaw; e.goto = null; e.arrived = true; } else moving = true;
    } else if (tgt && e.melee) {
      if (dist2(e, tgt) > 2) { this.steer(e, tgt.x, tgt.z, 5, dt, 1.6); moving = true; }
    } else if (e.follow) {
      const row = Math.floor(e.slot / 2) + 1, side = e.slot % 2 ? 1 : -1;
      const a = (this.formYaw ?? p.yaw), out = !this.w.indoor, back = out ? 0.2 + (row - 1) * 1.6 : 1.5 + row * 1.8, off = side * (out ? 2.6 + row * 2.2 : 1.6 + row * 0.9);
      if (p.speed > 1) this.formYaw = dampAngle(this.formYaw ?? p.yaw, p.yaw, 1.5, dt);
      const tx = p.x - Math.sin(a) * back + Math.cos(a) * off, tz = p.z - Math.cos(a) * back - Math.sin(a) * off;
      const d = Math.hypot(tx - e.x, tz - e.z);
      if (d > 45) { const f = this.w.free(tx, tz); e.x = f.x; e.z = f.z; e.y = this.w.height(f.x, f.z); }
      else if (d > (e.speed > 0.5 ? 0.6 : 2.5)) {
        if (this.rules.swim) { this.swimTo(e, tx, p.y, tz, Math.min(9, d * 1.5), dt, 4); }
        else this.steer(e, tx, tz, clamp(d * 1.2, 2, this.suit ? 12 : 8), dt, 0.5);
        moving = true;
      }
    }
    if (e.route) return;
    if (!moving) { e.speed = damp(e.speed, 0, 10, dt); if (!tgt) { if (e.rest !== undefined) e.yaw = dampAngle(e.yaw, e.rest, 5, dt); else if (dist2(e, p) < 6 && !e.pose) this.face(e, p, dt, 3); } }
    if (e.st === 'strike' && e.stT > 0.4) e.st = 'move';
    if (tgt) {
      if (!moving || !e.melee) this.face(e, tgt, dt, 10);
      if (e.cd <= 0) {
        const k = (this.allyMul || 1) * (p.buff > 0 ? 1.5 : 1) * (this.squadK || 1);
        if (e.melee) { if (dist2(e, tgt) < 2.8) { e.cd = 1.1; e.st = 'strike'; e.stT = 0; e.stN = (e.stN || 0) + 1; this.allyHit(tgt, T.allyDps * 1.5 * k, 'melee'); } }
        else {
          e.cd = this.rand.range(0.7, 1.4);
          const from = { x: e.x, y: e.y + 1.4, z: e.z }, to = this.center(tgt);
          if (this.w.sees(from, to)) { this.emit('afire', { id: e.id, from, to }); this.allyHit(tgt, T.allyDps * k, 'ally'); }
        }
      }
    }
  }

  // Squadmates wear enemies down and leave most of the finishing to the player.
  allyHit(e, dmg, how) {
    const ob = this.obj;
    if (dmg >= e.hp && ob?.t === 'fight' && !ob.autoEnd) {
      const share = (ob.allyKills || 0) + 1 <= Math.floor(ob.need * T.allyKillShare) || (this.t - (this.lastKill || ob.t0) > 15);
      if (!share) { e.hp = Math.max(1, Math.min(e.hp, e.maxHp * 0.1)); return; }
      ob.allyKills = (ob.allyKills || 0) + 1;
    }
    this.damage(e, dmg, how, 'ally');
  }

  // ------------------------------------------------------------ interaction
  interact(dt, inp, pr) {
    const p = this.p, ob = this.obj;
    let f = null, fd = 1e9;
    if (ob && !ob.done) {
      if (p.carry) { const d = dist2(p, ob.goal); if (d < (ob.r || 3.5)) f = this.dropFocus ||= { drop: true, label: ob.give || 'Set down', hold: 0.3, prog: 0 }; if (f) { f.x = ob.goal.x; f.z = ob.goal.z; f.label = ob.give || 'Set down'; } }
      else for (const it of this.items) {
        if (it.done || (it.after !== undefined && !this.items[it.after]?.done)) continue;
        const d = dist2(p, it); if (d < (it.r || T.useRadiusM) && d < fd) { fd = d; f = it; }
      }
      if (!f) for (const e of this.ents) if (e.alive && e.d?.capture && !(e.burst > 0) && dist2(p, e) < 3.2) { f = e.focus ||= { cap: e, label: 'Tackle', hold: 0.5, prog: 0 }; f.x = e.x; f.z = e.z; break; }
    }
    if (f !== p.focus) { if (p.focus && !p.focus.keep) p.focus.prog = 0; p.focus = f; }
    if (!f) { if (p.st === 'use') this.setSt('move'); return; }
    const hold = this.quick ? Math.min(f.hold, 0.1) : f.hold;
    if (inp.use || (f.auto) || (pr.use)) {
      f.latch = true;
    }
    if (!inp.use && !f.auto && !(inp.tapUse && f.latch)) { f.latch = false; f.prog = Math.max(0, f.prog - dt * 2); if (p.st === 'use') this.setSt('move'); return; }
    if (f.prog === 0) this.emit('useStart', { it: f });
    f.prog += dt / Math.max(hold, 0.01) * (1 + this.helpers(f) * 0.5);
    if (hold > 0.4 && p.speed < 1 && p.st === 'move') { this.setSt('use'); p.yaw = Math.atan2(f.x - p.x, f.z - p.z); }
    if (f.prog >= 1) {
      f.prog = 0; f.latch = false; p.focus = null; if (p.st === 'use') this.setSt('move');
      if (f.drop) { p.carry.done = true; p.carry = null; ob.n++; this.emit('deliver', { n: ob.n, x: f.x, z: f.z }); }
      else if (f.cap && f.cap.slips > 0 && !this.quick) { const c = f.cap; c.slips--; c.burst = T.captiveBurstS; c.pace = 1.6; this.emit('slipped', { x: c.x, y: c.y, z: c.z }); }
      else if (f.cap) { f.cap.alive = false; f.cap.gone = true; f.cap.caught = true; ob.n++; this.emit('caught', { x: f.x, z: f.z }); }
      else if (f.carry) { p.carry = f; f.taken = true; this.items = this.items.filter(i => i !== f); this.emit('take', { it: f }); }
      else { f.done = true; ob.n++; this.bonus += f.bonus || 10; this.emit('used', { it: f }); }
    }
  }
  helpers(f) { let n = 0; for (const q of this.peers.values()) if (Math.hypot(q.x - f.x, q.z - f.z) < 8) n++; return Math.min(n, 3); }

  // A squadmate elsewhere on the same field lends fire.
  peerFire(from, to) {
    let best = null, bd = 4;
    for (const e of this.ents) if (e.team === 'foe' && e.alive && !e.d.harmless && e.d.ai !== 'static') { const d = Math.hypot(e.x - to.x, e.z - to.z); if (d < bd) { bd = d; best = e; } }
    if (!best) best = this.nearestFoe(from, 40);
    if (best && !best.d.spare && best.d.ai !== 'static') { this.damage(best, 12, 'ally', 'peer'); return this.center(best); }
    return null;
  }

  updateObjective(dt, inp) {
    const ob = this.obj, p = this.p; if (!ob || ob.done || ob.failed || p.dead) return;
    const el = ob.el = this.t - ob.t0;
    if (ob.limit && el > ob.limit) { if (ob.soft) { ob.late = true; } else return this.fail(ob.why || 'Out of time'); }
    switch (ob.t) {
      case 'go':
        if (ob.meet) { const e = this.npc(ob.meet); if (e) { ob.goal = { x: e.x, z: e.z }; if (e.goto && el > 12) e.goto = null; } }
        if (dist2(p, ob.goal) < ob.r) this.complete(); break;
      case 'use': if (ob.n >= ob.need && (!ob.goal || dist2(p, ob.goal) < 3.5)) this.complete(); break;
      case 'free': if (ob.goal ? dist2(p, ob.goal) < 3 && ob.n >= ob.need : ob.n >= Math.max(1, ob.need)) this.complete(); break;
      case 'carry':
        if (ob.race) ob.rival = Math.min(1, el / ob.race);
        if (ob.n >= ob.need) { if (ob.race && ob.rival < 1) { ob.won = true; this.bonus += 200; } this.complete(); }
        break;
      case 'fight': {
        if (ob.skeet) { // keep targets in the air until enough are hit
          ob.sk = (ob.sk || 0) - dt;
          if (ob.n >= (this.quick ? 1 : ob.skeet)) return this.complete();
          if (ob.sk <= 0) { ob.sk = 1.3; const a = this.w.anchor(ob.at); const ang = Math.atan2(a.x - p.x, a.z - p.z) + this.rand.range(-1.2, 1.2);
            this.spawn('skeet', a.x, a.z, { wave: true, y: 1.5, vx: Math.sin(ang) * 5, vz: Math.cos(ang) * 5, vy: 13 }); this.emit('toss', { x: a.x, z: a.z }); }
          break;
        }
        if (ob.autoEnd) { // others carry out the order whether or not the player joins in
          const lim = this.quick ? 2 : ob.autoEnd; ob.autoT = (ob.autoT ?? lim * 0.3) - dt;
          if (ob.autoT <= 0) { ob.autoT = lim * 0.7 / Math.max(1, ob.need); const f = this.ents.find(e => e.wave && e.alive); if (f) { const a = this.ents.find(e => e.team === 'ally' && e.follow) ; if (a) this.emit('afire', { id: a.id, from: { x: a.x, y: a.y + 1.4, z: a.z }, to: this.center(f) }); this.kill(f, 'beam', 'ally'); } }
        }
        const left = this.ents.filter(e => e.wave && e.alive && e.team === 'foe').length;
        if (left <= (ob.overlap || 0)) {
          if (ob.wave >= ob.waves.length) { if (left === 0) this.complete(); }
          else if (this.breathe(dt, left ? 0 : T.waveGapS)) this.nextWave();
        }
        break;
      }
      case 'survive':
        if (el >= ob.time) { this.complete(); break; }
        if (this.ents.filter(e => e.wave && e.alive).length < 2 && this.breathe(dt, T.surviveGapS)) this.nextWave();
        break;
      case 'hold': {
        if (ob.broke > 15) { if (ob.strict) return this.fail(ob.why || 'You fired'); ob.broke = 0; ob.slips = (ob.slips || 0) + 1; this.emit('slip'); }
        if (ob.calm && p.speed > ob.calm) { ob.rushed = (ob.rushed || 0) + dt; if (ob.rushed > 0.6) { ob.rushed = 0; this.hurt(10, ob.why || 'Psychic backlash', p); this.emit('backlash'); } }
        if (ob.goalAt && !ob.goal) ob.goal = this.w.anchor(ob.goalAt);
        if (ob.goal ? dist2(p, ob.goal) < 3.5 : el >= ob.time) this.complete();
        break;
      }
      case 'wait': if (el >= ob.time) this.complete(); break;
      case 'escort': {
        const e = ob.e; if (!e) return this.complete();
        const g = ob.route[ob.leg], near = dist2(e, p) < 14 && this.hostiles().length === 0;
        ob.waiting = !near;
        if (near) { if (this.steer(e, g.x, g.z, ob.pace || 3.5, dt, 1)) { ob.leg++; ob.n = ob.leg; if (ob.ambush?.[ob.leg]) for (const q of ob.ambush[ob.leg]) this.spawnGroup(q); if (ob.leg >= ob.route.length) { e.route = false; this.complete(); } } }
        else e.speed = damp(e.speed, 0, 10, dt);
        break;
      }
    }
  }
  // Where the HUD should point.
  markers() {
    const ob = this.obj, out = []; if (!ob || ob.done) return out;
    if (ob.t === 'carry') { if (this.p.carry) out.push({ ...ob.goal, main: true }); else for (const i of this.items) out.push(i); }
    else if (ob.t === 'use' || ob.t === 'free') { for (const i of this.items) if (!i.done && (i.after === undefined || this.items[i.after]?.done)) out.push({ x: i.x, y: i.y, z: i.z, label: i.label, opt: ob.t === 'free' }); if (ob.goal && ob.n >= ob.need) out.push({ ...ob.goal, main: true }); }
    else if (ob.t === 'escort' && ob.e) out.push({ x: ob.e.x, y: ob.e.y, z: ob.e.z, main: true });
    else if (ob.goal) out.push({ ...ob.goal, main: true });
    if (ob.t === 'fight') for (const e of this.ents) if (e.wave && e.alive && e.team === 'foe') out.push({ x: e.x, y: e.y + e.h, z: e.z, foe: !e.d.capture, main: !!e.d.capture });
    return out;
  }
}
