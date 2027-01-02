// Gameplay simulation: the player controller, brawling, foes and encounters. Pure JavaScript.
import { T } from '../core/tuning.js';
import { TUNE as U, MOVES, KIT, FOE, KIT_OF } from './tuning.js';
import { GAMES } from './games.js';
import BARKS from './lines/barks.js';
import { approach, clamp, damp, dampAngle, dist, dist2, turnTo, wrap, yawTo, norm, sub, madd, lerp, local } from '../core/math.js';

export function create(g) { return new Play(g); }
const flat = (a, b) => { const x = b[0] - a[0], z = b[2] - a[2], l = Math.hypot(x, z) || 1; return [x / l, 0, z / l]; };
const BARK = {}; for (const id in BARKS) (BARK[id.split('.')[0]] ||= []).push(id);
const SHOT_FX = { arrow: 'hit', magic: 'magic_burst', fire: 'flame_puff', rock: 'debris', tomato: 'food_splat', pie: 'food_splat', slipper: 'bonk', apple: 'food_splat' };
const SHOT_SFX = { arrow: 'thud', magic: 'zap', fire: 'fire_whoosh', rock: 'thud', tomato: 'splat', pie: 'splat', slipper: 'bonk' };

class Play {
  constructor(g) { this.g = g; this.tune = U; this.boost = { dmg: 1, taken: 1 }; this.fails = {}; this.taught = new Set(); this.reset(); }
  reset() {
    Object.assign(this, { fighters: [], shots: [], zones: [], enc: null, power: U.powerStart, combo: 0, comboT: 0, hud: null, waveN: 0, target: null, barkT: 2, botT: 0, K: null, opts: {} });
    this.g.cam.group = null; this.g.cam.assist = null;
  }
  get diff() { return clamp(this.g.difficulty ?? 1, 0, 2); }
  kitFor(a, name) { return KIT[name] ? name : KIT_OF[a.cast] || 'brawler'; }
  sizeK(a) { return clamp(0.62 + a.height * 0.21, 0.68, 1.25); }

  possess(a, o = {}) {
    const prev = a.f?.hero ? a : null, keep = prev && o.keepHp ? a.hp / a.maxHp : 1;
    this.drop(a);
    this.opts = o; this.kitName = o.kit || 'explore';
    const K = this.K = KIT[this.kitName === 'fight' ? this.kitFor(a) : this.kitName] || KIT.explore;
    a.hp = a.maxHp = o.hp || K.hp || 100; a.hp *= keep; a.alive = true;
    a.f = { hero: true, state: 'idle', t: 0, inv: 0, coyote: 0, jbuf: 0, jumps: 0, buf: null, chain: 0, chainT: 0, cool: 0, kv: [0, 0], idle: 0, charge: 0, safe: [...a.pos], safeT: 0, rising: false };
    if (K.held && !a.held.handR && this.kitName !== 'explore') { a.hold(K.held); a.f.gave = true; }
    if (K.sneak) a.sneak = true;
    a.ctrl = (act, dt) => this.control(act, dt);
  }
  release(a) { this.drop(a); if (a.f?.gave) a.hold(null); if (a.f?.hero && /fight|guard|carry/.test(a.base)) a.base = 'idle'; a.ctrl = null; a.f = null; a.sneak = false; a.roll = 0; this.fighters = this.fighters.filter(f => f !== a); }
  setState(a, s) { a.f.state = s; a.f.t = 0; }

  // ------------------------------------------------------------ player
  control(a, dt) {
    const g = this.g, inp = g.input, K = this.K, o = this.opts, F = a.f;
    if (a.goal || a.mode === 'fixed') { if (F.state !== 'idle' && a.alive) this.rest(a); return false; }
    F.t += dt; F.inv -= dt; F.cool -= dt;
    if (!a.alive) { a.speed = 0; this.slide(a, dt); return true; }
    if (!g.free) {
      if (F.state !== 'idle') this.rest(a);
      a.speed = approach(a.speed, 0, 40 * dt); a.vel[0] = a.vel[2] = 0; a.roll = 0; F.jbuf = 0; F.buf = null;
      if (a.mode === 'ground') a.settle(dt);
      return a.faceTarget === null;
    }
    const mv = g.moveVec(), mag = Math.min(1, Math.hypot(mv[0], mv[2]));
    if (a.mode === 'fly') {
      const top = 10 * (o.speed || 1) * (inp.down.sprint ? 1.6 : 1);
      a.vel = [damp(a.vel[0], mv[0] * top, 5, dt), damp(a.vel[1], ((inp.down.jump ? 1 : 0) - (inp.down.dodge || inp.down.sneak ? 1 : 0)) * 7, 5, dt), damp(a.vel[2], mv[2] * top, 5, dt)];
      for (let i = 0; i < 3; i++) a.pos[i] += a.vel[i] * dt; g.world.contain(a.pos, a.radius);
      a.speed = Math.hypot(a.vel[0], a.vel[2]); if (a.speed > 0.5) { a.moveDir = [a.vel[0] / a.speed, 0, a.vel[2] / a.speed]; a.yaw = turnTo(a.yaw, Math.atan2(a.vel[0], a.vel[2]), 8 * dt); }
      return true;
    }
    const walkOnly = o.walkOnly || K.walk;
    if (K.sneak) a.sneak = !inp.down.sprint; else if (inp.consume('sneak') && !this.enc) a.sneak = !a.sneak;
    if (K.moves && !o.noFight) this.fightInput(a, dt, mv, mag);

    // horizontal motion
    const k = this.sizeK(a) * (o.speed || 1) * (K.speed || 1), grip = U.surfaceGrip[a.surface] || 1;
    let top = (F.state === 'carry' ? U.carryMps : a.sneak ? U.sneakMps : walkOnly ? U.walkMps : inp.down.sprint ? U.runMps : U.jogMps) * k * mag * (a.surface === 'mud' ? 0.8 : 1);
    let free = F.state === 'idle' || F.state === 'carry';
    if (F.state === 'attack' && F.mv && F.t > F.cancel && mag > 0.3 && !F.buf) { this.rest(a); free = true; }
    if (F.state === 'charge') { free = true; top *= 0.45; }
    if (free) {
      const dx = mag > 0.05 ? mv[0] / mag : 0, dz = mag > 0.05 ? mv[2] / mag : 0;
      const tx = dx * top, tz = dz * top, ex = tx - a.vel[0], ez = tz - a.vel[2], el = Math.hypot(ex, ez);
      const cur = Math.hypot(a.vel[0], a.vel[2]), turning = cur > 1 && (a.vel[0] * dx + a.vel[2] * dz) / cur < 0.3;
      let rate = (U.jogMps * k) / (mag > 0.05 ? U.accelSec : U.decelSec) * grip * (turning ? U.turnMul : 1);
      if (!a.grounded) rate *= mag > 0.05 ? U.airControlFrac : 0.08;
      else if (cur > top + 0.5 && mag > 0.05 && !turning) rate = cur / U.overspeedDecaySec;
      const s = Math.min(el, rate * dt); if (el > 1e-6) { a.vel[0] += ex / el * s; a.vel[2] += ez / el * s; }
      if (mag > 0.05) {
        const want = Math.atan2(dx, dz), d = wrap(want - a.yaw);
        if (turning && cur > 5.5 && a.grounded && d * d > 4) g.fx('skid', { pos: [...a.pos], surface: a.surface });
        a.yaw = turnTo(a.yaw, want, U.turnRadPerSec * dt); a.roll = damp(a.roll, clamp(-d, -1, 1) * U.leanRad * clamp(cur / 6), 10, dt);
      } else a.roll = damp(a.roll, 0, 10, dt);
    } else if (F.state === 'dodge') {
      const v = U.dodgeMps * k * (1.15 - 0.6 * F.t / U.dodgeSec); a.vel[0] = F.dir[0] * v; a.vel[2] = F.dir[2] * v;
    } else if (F.state === 'dash') { a.vel[0] = F.dir[0] * 20; a.vel[2] = F.dir[2] * 20; }
    else if (F.lunge && F.lunge.t > 0) { F.lunge.t -= dt; a.vel[0] = F.lunge.v[0]; a.vel[2] = F.lunge.v[2]; }
    else if (a.grounded || F.state !== 'attack') { a.vel[0] = damp(a.vel[0], 0, 18, dt); a.vel[2] = damp(a.vel[2], 0, 18, dt); }
    a.speed = free || F.state === 'dodge' || F.state === 'dash' ? Math.hypot(a.vel[0], a.vel[2]) : 0;
    if (a.speed > 0.05) a.moveDir = [a.vel[0] / a.speed, 0, a.vel[2] / a.speed];

    // jumping
    const H = U.jumpHeightM * (K.jump || 1) * (o.jump || 1) * clamp(0.55 + a.height * 0.25, 0.6, 1.15), grav = 2 * H / U.jumpApexSec ** 2, v0 = 2 * H / U.jumpApexSec;
    if (a.grounded) { F.coyote = U.on.coyote ? U.coyoteMs / 1000 : 0.001; F.jumps = 0; } else F.coyote -= dt;
    F.jbuf = inp.hit.jump ? (U.on.buffer ? U.jumpBufferMs / 1000 : 0.001) : F.jbuf - dt;
    const canJump = !walkOnly && !o.noJump && (F.state === 'idle' || (F.state === 'attack' && F.t > F.cancel));
    if (canJump && F.jbuf > 0) {
      const ground = F.coyote > 0 && F.jumps === 0, air = !ground && inp.hit.jump && !a.grounded && Math.max(1, F.jumps) < (o.jumps || K.jumps || 1);
      if (ground || air) {
        if (F.state !== 'idle') this.rest(a);
        a.vel[1] = v0 * (air ? Math.sqrt(U.airJumpFrac) : 1); F.jumps = air ? Math.max(1, F.jumps) + 1 : 1; a.grounded = false; F.coyote = F.jbuf = 0; F.rising = true; F.cut = false;
        a.boing(0.5); a.anim(air ? 'double_jump' : 'jump', { fade: 0.05 }); g.sfx('jump', { vol: 0.45, actor: a }); g.event('jump', { actor: a, air });
        if (air) g.fx('dust', { pos: [...a.pos], scale: 0.6 });
      }
    }
    if (F.rising && !F.cut && !inp.down.jump && a.vel[1] > 0 && !g.auto) { F.cut = true; a.vel[1] *= U.jumpCutFrac; }

    // integrate
    const ox = a.pos[0], oz = a.pos[2];
    const step = Math.min(T.stepUpM, Math.max(0.2, a.height * 0.25));
    const wall = g.world.sweep(a.pos, (a.vel[0] + F.kv[0]) * dt, (a.vel[2] + F.kv[1]) * dt, a.radius, a.height, step); g.world.contain(a.pos, a.radius);
    F.kv[0] = damp(F.kv[0], 0, U.knockDecayK, dt); F.kv[1] = damp(F.kv[1], 0, U.knockDecayK, dt);
    if (wall && !a.grounded && U.on.ledge && mag > 0.3 && a.vel[1] < 3 && wall.col.y1 - a.pos[1] < U.ledgeCatchM) { a.pos[1] = wall.col.y1; a.vel[1] = 0; a.pos[0] = ox + a.vel[0] * dt; a.pos[2] = oz + a.vel[2] * dt; }
    // Outside a fight, keep leaning on bystanders and they let you squeeze past.
    let met = false; const give = !this.enc && (F.squeeze || 0) > U.squeezeSec;
    for (const b of g.actors.values()) if (b !== a && b.solid && b.visible && b.alive && !b.mount && b.mode === 'ground' && Math.abs(b.pos[1] - a.pos[1]) < 1.5 && F.state !== 'dash') {
      const d = dist2(a.pos, b.pos), m = (a.radius + b.radius) * 0.85; if (d < m && d > 1e-4) { met = true; const p = (m - d) * (give ? U.squeezeFrac : b.leader ? 0.2 : 0.7); a.pos[0] += (a.pos[0] - b.pos[0]) / d * p; a.pos[2] += (a.pos[2] - b.pos[2]) / d * p; }
    }
    if (met) { g.world.push(a.pos, a.radius, a.height, step); g.world.contain(a.pos, a.radius); }
    F.squeeze = met && mag > 0.3 ? (F.squeeze || 0) + dt : Math.max(0, (F.squeeze || 0) - dt * 2);
    if (a.vel[1] > 0 && g.world.ceiling(a.pos[0], a.pos[1] + 0.5, a.pos[2]) < a.pos[1] + a.height + a.vel[1] * dt) a.vel[1] = 0;
    const gr = g.world.ground(a.pos[0], a.pos[1], a.pos[2], step);
    if (a.grounded && gr && a.pos[1] - gr.y < T.snapDownM && a.vel[1] <= 0) { a.pos[1] = gr.y; a.surface = gr.mat; a.vel[1] = 0; }
    else {
      a.grounded = false;
      let gm = a.vel[1] < 0 ? U.fallGravityMul : 1; if (F.rising && inp.down.jump && Math.abs(a.vel[1]) < v0 * U.apexBandFrac) gm = U.apexHangMul;
      if (F.state === 'attack' && F.airHang > 0) { F.airHang -= dt; gm = 0.15; a.vel[1] = Math.max(a.vel[1], -1); }
      a.vel[1] = Math.max(-U.maxFallMps, a.vel[1] - grav * gm * dt); a.pos[1] += a.vel[1] * dt;
      if (gr && a.pos[1] <= gr.y && a.vel[1] <= 0) {
        const v = -a.vel[1]; a.pos[1] = gr.y; a.vel[1] = 0; a.grounded = true; a.surface = gr.mat; F.rising = false;
        if (v > 5) { const hard = v > U.hardLandMps; g.sfx(hard ? 'land_heavy' : 'land', { vol: clamp(v / 16, 0.25, 0.9), surface: gr.mat, actor: a }); g.fx('land_dust', { pos: [...a.pos], surface: gr.mat, scale: clamp(v / 12, 0.5, 1.6) * k }); a.boing(-clamp(v / 18, 0.25, 0.8)); if (F.state === 'idle' && a.speed < 2) a.anim(hard ? 'land_hard' : 'land', { fade: 0.04 }); if (hard) g.shake(0.25); g.event('land', { actor: a, v }); }
      }
    }
    if (a.grounded && (F.safeT -= dt) <= 0 && gr && !gr.col?.src?.id?.startsWith?.('prop:')) { F.safeT = 0.5; F.safe = [...a.pos]; }
    if (a.pos[1] < g.world.killY) {
      g.event('fell', { actor: a });
      if (this.enc?.spec.noFail || o.noFall || this.enc?.spec.fallKills === false) { a.place(F.safe); a.f.inv = 1; }
      else if (g.state === 'play') g.fail(o.fallText || 'You took a tumble.');
    }
    // stance and idle life
    if (F.state === 'idle') {
      const stance = this.enc && K.moves ? 'fight_idle' : o.base || 'idle';
      if (a.base !== stance && (a.base === 'idle' || a.base === 'fight_idle' || a.base === 'carry' || a.base === o.base)) a.base = stance;
      F.idle = a.speed < 0.1 && !a.act ? F.idle + dt : 0;
      if (F.idle > U.idleFidgetSec && !this.enc && !g.line) { F.idle = -g.rand() * 4; a.anim(g.rand.pick(['look_around', 'scratch', 'yawn', 'shrug'])); }
    }
    return true;
  }
  slide(a, dt) { const F = a.f; if (!F?.kv) return; this.g.world.sweep(a.pos, F.kv[0] * dt, F.kv[1] * dt, a.radius, a.height); F.kv[0] = damp(F.kv[0], 0, 6, dt); F.kv[1] = damp(F.kv[1], 0, 6, dt); if (a.mode === 'ground') a.settle(dt); }
  rest(a) { const F = a.f; if (F.state === 'carry') this.drop(a); if (F.state === 'attack' || F.state === 'charge' || F.state === 'special') { if (a.act && !a.act.hold) a.stopAnim(); } this.setState(a, 'idle'); F.mv = F.lunge = null; F.charge = 0; }

  // ------------------------------------------------------------ player fighting
  foes(a) { return this.fighters.filter(f => f.alive && !f.removed && f.visible && f.team !== a.team && f.team !== 'neutral'); }
  get enemies() { return this.fighters.filter(f => f.alive && !f.removed && f.team === 'foe'); }
  nearest(a, max = 1e9) { let b = null, bd = max; for (const f of this.foes(a)) { const d = dist(a.pos, f.pos) - f.radius; if (d < bd) { bd = d; b = f; } } return b; }
  pick(a, mv, mag, range = U.magnetRangeM) {
    const yaw = mag > 0.2 ? Math.atan2(mv[0], mv[2]) : a.yaw; let best = null, bs = 1e9;
    for (const f of this.foes(a)) {
      const d = dist2(a.pos, f.pos) - f.radius - a.radius; if (d > range || Math.abs(f.pos[1] - a.pos[1]) > 3) continue;
      const ang = Math.abs(wrap(yawTo(a.pos, f.pos) - yaw)); if (mag > 0.2 && ang > U.magnetConeRad * 1.4 && d > 1) continue;
      const s = d + ang * 2.2 + (f === this.target ? -0.6 : 0) + (f.f.state === 'down' ? 2 : 0); if (s < bs) { bs = s; best = f; }
    }
    return best;
  }
  fightInput(a, dt, mv, mag) {
    const g = this.g, inp = g.input, F = a.f, K = this.K;
    for (const b of ['attack', 'heavy', 'dodge', 'special', 'grab']) if (inp.consume(b)) F.buf = { b, t: U.on.buffer ? U.actionBufferMs / 1000 : 0.02 };
    if (!F.buf && U.opts.holdToCombo && inp.down.attack && F.state === 'idle') F.buf = { b: 'attack', t: 0.02 };
    if (F.buf && (F.buf.t -= dt) < -0.02) F.buf = null;
    if (F.state === 'idle' && (F.chainT -= dt) <= 0) F.chain = 0;
    const b = F.buf?.b, open = F.state === 'idle' || (F.state === 'attack' && F.t >= F.cancel);

    if (b === 'dodge' && F.cool <= 0 && F.state !== 'dodge' && F.state !== 'special' && F.state !== 'dash' && (this.enc || F.state !== 'idle' || !g.ui.activity)) {
      F.buf = null; this.drop(a); this.setState(a, 'dodge'); F.mv = F.lunge = null;
      F.dir = mag > 0.2 ? [mv[0] / mag, 0, mv[2] / mag] : [-Math.sin(a.yaw), 0, -Math.cos(a.yaw)];
      if (mag > 0.2) a.yaw = Math.atan2(F.dir[0], F.dir[2]);
      F.inv = Math.max(F.inv, U.dodgeInvSec); F.cool = U.dodgeSec + U.dodgeCoolSec; F.perfect = false;
      a.anim(mag > 0.2 ? 'roll' : 'dodge', { dur: U.dodgeSec + 0.1, fade: 0.04 }); g.sfx('roll', { vol: 0.6 }); g.fx('dust', { pos: [...a.pos], scale: 0.7, surface: a.surface }); g.event('dodge', { actor: a });
      for (const f of this.enemies) if (f.f.state === 'wind' && f.f.wind - f.f.t < U.perfectDodgeSec + 0.1 && dist2(f.pos, a.pos) < 6) { this.perfectDodge(a); break; }
      return;
    }
    switch (F.state) {
      case 'dodge': if (F.t >= U.dodgeSec) { this.setState(a, 'idle'); a.vel[0] *= 0.5; a.vel[2] *= 0.5; } return;
      case 'hurt': if (F.t >= U.hurtStunSec) this.setState(a, 'idle'); return;
      case 'attack': this.runMove(a); break;
      case 'special': case 'dash': this.runSpecial(a, dt); return;
      case 'carry': this.carry(a, b, mv, mag); return;
      case 'charge':
        F.charge += dt; if (F.charge > U.chargeSec && !F.full) { F.full = true; g.fx('sparkle', { actor: a }); g.sfx('chime', { vol: 0.5 }); }
        a.effect('glow', clamp(F.charge / U.chargeSec) * 0.6);
        if (!inp.down.heavy || F.charge > 1.5) { a.effect('glow', 0); const full = F.full; F.full = false; F.charge = 0; this.startMove(a, K.heavy, mv, mag, full ? U.chargeMul : 1); }
        return;
    }
    if (!b || !open) return;
    F.buf = null;
    if (b === 'attack') {
      if (!a.grounded) return this.startMove(a, K.air, mv, mag);
      const i = F.chain % K.moves.length; F.chain = i + 1; F.chainT = U.comboResetSec; this.startMove(a, K.moves[i], mv, mag);
    } else if (b === 'heavy') {
      if (F.state === 'attack' && F.chain >= 2) { F.chain = 0; return this.startMove(a, K.heavy === 'slam' || K.heavy === 'hammer' ? 'uppercut' : K.heavy, mv, mag, 1.15); }
      if (inp.down.heavy && this.enc && a.grounded) { this.setState(a, 'charge'); F.charge = 0; F.full = false; F.lunge = null; a.anim('windup_heavy', { hold: true, dur: U.chargeSec }); return; }
      this.startMove(a, K.heavy, mv, mag);
    } else if (b === 'special') {
      if (this.power >= U.specialCost) this.startSpecial(a, mv, mag); else if (this.enc) { g.sfx('ui_error', { vol: 0.4 }); g.event('refused', { what: 'special' }); }
    } else if (b === 'grab') this.tryGrab(a, mv, mag);
  }
  perfectDodge(a) {
    const g = this.g; if (a.f.perfect) return; a.f.perfect = true;
    this.power = Math.min(1, this.power + U.powerPerDodge); g.score(50, 'dodge'); g.stats.perfect++; g.event('perfectDodge', { actor: a });
    if (U.opts.cinematic && !this.enc?.spec.external) g.slowmo(U.perfectSlowFrac, U.perfectSlowSec, { now: true });
    g.sfx('chime'); g.toast('Perfect dodge!', 1.2);
  }
  startMove(a, name, mv, mag, mul = 1) {
    const g = this.g, F = a.f, K = this.K, m = MOVES[name] || MOVES.jab, meta = g.clip(m.clip);
    // Player wind-up stays short: long clips are sped up so contact lands quickly.
    const first = meta.hits[0] ?? meta.dur * 0.4, rate = Math.max(m.speed || (m.heavy ? 1 : 1.15), first / (m.heavy ? 0.3 : 0.12));
    const hits = (meta.hits.length ? meta.hits : [first]).map(h => h / rate);
    this.setState(a, 'attack'); Object.assign(F, { mv: m, hits, hi: 0, mul, end: meta.dur / rate, cancel: hits[hits.length - 1] + (m.heavy ? U.heavyRecoverSec : U.cancelAfterSec + 0.08), lunge: null, landed: false });
    a.anim(m.clip, { speed: rate, fade: 0.05 });
    const t = this.target = U.on.magnet ? this.pick(a, mv, mag, U.magnetRangeM + (m.lunge || 0)) : null;
    let go = m.lunge ? m.lunge * 0.6 : 0.35;
    if (t) { a.yaw = yawTo(a.pos, t.pos); go = clamp(dist2(a.pos, t.pos) - (a.radius + t.radius + K.reach * 0.55), 0, U.lungeMaxM + (m.lunge || 0)); }
    else {
      if (mag > 0.2) a.yaw = Math.atan2(mv[0], mv[2]);
      const p = this.propNear(a, 3); if (p && mag <= 0.2) a.yaw = yawTo(a.pos, p.pos);
    }
    const lt = Math.max(0.06, hits[0]); if (go > 0.05) F.lunge = { t: lt, v: [Math.sin(a.yaw) * go / lt, 0, Math.cos(a.yaw) * go / lt] };
    if (!a.grounded) F.airHang = 0.25;
    g.sfx(m.blade ? 'swish' : m.heavy ? 'whoosh_heavy' : 'whoosh', { vol: 0.5, rate: 0.9 + g.rand() * 0.2 });
    g.event('swing', { actor: a, move: name, heavy: !!m.heavy });
  }
  runMove(a) {
    const F = a.f, m = F.mv;
    while (F.hi < F.hits.length && F.t >= F.hits[F.hi]) { F.hi++; this.strike(a, m, F.mul); if (F.state !== 'attack') return; }
    if (F.t >= F.end) { this.setState(a, 'idle'); F.mv = null; }
  }
  propNear(a, r) { let best = null, bd = r; for (const p of this.g.props.values()) if (p.breakable && !p.broken && p.visible) { const d = dist2(p.pos, a.pos) - Math.max(p.size[0], p.size[2]) / 2; if (d < bd) { bd = d; best = p; } } return best; }
  smashNear(a, r, arc = 3.2, power = 1) {
    let n = 0;
    for (const p of [...this.g.props.values()]) {
      if (!p.breakable || p.broken || !p.visible || Math.abs(p.pos[1] - a.pos[1]) > 2.5) continue;
      const half = Math.max(p.size[0], p.size[2]) / 2, d = dist2(p.pos, a.pos);
      if (d > r + half || (arc < 3 && d > half + a.radius && Math.abs(wrap(yawTo(a.pos, p.pos) - a.yaw)) > arc + 0.4)) continue;
      p.hp -= power; n++;
      if (p.hp <= 0) { p.destroy({ dir: flat(a.pos, p.pos), force: power }); this.g.score(10, 'smash'); this.stop(30); }
      else { this.g.fx('hit', { pos: p.center }); this.g.sfx('thud', { pos: p.pos }); this.g.event('propHit', { prop: p }); }
    }
    return n;
  }
  stop(ms) { if (U.on.hitStop) this.g.freeze(ms / 1000); }
  inArc(a, f, reach, arc) { const d = dist2(a.pos, f.pos) - f.radius; return d <= a.radius + reach && Math.abs(f.pos[1] - a.pos[1]) < 2.5 && (arc >= 3 || d < a.radius + 0.3 || Math.abs(wrap(yawTo(a.pos, f.pos) - a.yaw)) <= arc); }
  strike(a, m, mul) {
    const g = this.g, K = this.K, reach = K.reach * clamp(this.sizeK(a), 0.8, 1.2) + m.reach, dir = [Math.sin(a.yaw), 0, Math.cos(a.yaw)];
    if (m.blade) g.fx('slash', { pos: a.at(0, a.height * 0.55, a.radius + 0.5), dir, actor: a });
    if (m.fx) { g.fx(m.fx, { pos: a.at(0, 0, 0.8), scale: 1, radius: reach + a.radius }); g.shake(0.35); g.sfx('land_heavy'); }
    let n = 0;
    for (const f of this.foes(a)) if (this.inArc(a, f, reach, m.arc)) {
      const heavy = !!m.heavy || mul > 1.2;
      if (this.damage(f, m.dmg * K.dmg * mul, a, { heavy, knock: m.knock * (mul > 1.2 ? 1.3 : 1), launch: m.launch, down: m.down || mul > 1.2, sfx: m.sfx || (m.blade ? 'clang' : null), blade: m.blade }) > 0) n++;
    }
    this.smashNear(a, a.radius + reach, m.arc, m.heavy ? 3 : 1);
    if (n) { a.f.landed = true; this.bump(n); }
  }
  bump(n = 1) { this.combo += n; this.comboT = U.comboDropSec; this.g.stats.combo = Math.max(this.g.stats.combo, this.combo); this.power = Math.min(1, this.power + U.powerPerHit * Math.min(2, n)); if (this.combo % 10 === 0) { this.g.score(this.combo * 5, 'combo'); this.g.event('combo', { n: this.combo }); } }

  // ------------------------------------------------------------ specials
  startSpecial(a, mv, mag) {
    const g = this.g, S = this.K.special, F = a.f; this.power -= U.specialCost; this.drop(a);
    const t = this.pick(a, mv, mag, S.r) || this.nearest(a, S.r); if (t) a.yaw = yawTo(a.pos, t.pos); else if (mag > 0.2) a.yaw = Math.atan2(mv[0], mv[2]);
    this.setState(a, 'special'); Object.assign(F, { sp: S, fired: 0, lunge: null, mv: null, dir: [Math.sin(a.yaw), 0, Math.cos(a.yaw)], struck: new Set() });
    F.inv = Math.max(F.inv, 1.2); F.spEnd = S.kind === 'flurry' ? 0.2 + S.n * 0.16 + 0.2 : 0.85;
    a.anim(S.clip, { dur: S.kind === 'dash' ? 0.35 : Math.max(0.7, F.spEnd), fade: 0.05 }); a.emote(S.kind === 'charm' ? 'pleading' : 'determined');
    if (S.kind === 'charm') a.effect('bigeyes', 1);
    g.sfx('riser', { vol: 0.4 }); g.event('special', { actor: a, kind: S.kind }); this.bark(a, 'special', 0.7);
    if (U.opts.cinematic) { g.cam.fovAdd = -6; }
  }
  runSpecial(a, dt) {
    const g = this.g, F = a.f, S = F.sp, hit = (f, o = {}) => { this.damage(f, S.dmg, a, { heavy: true, knock: 10, down: !S.stun, special: true, ...o }); this.bump(1); this.power = Math.max(0, this.power - U.powerPerHit); if (S.stun && f.alive) this.stun(f, f.f.arch.boss ? S.stun * 0.4 : S.stun, S.kind); };
    const near = r => this.foes(a).filter(f => dist2(a.pos, f.pos) - f.radius < r);
    if (F.state === 'dash') {
      for (const f of near(1.8)) if (!F.struck.has(f)) { F.struck.add(f); hit(f, { launch: 6 }); }
      this.smashNear(a, 1.5, 3.2, 3);
      if (F.t > S.r / 20) { this.endSpecial(a); }
      return;
    }
    if (S.kind === 'flurry') {
      if (F.t > 0.15 + F.fired * 0.16 && F.fired < S.n) {
        F.fired++; const l = near(S.r).sort((x, y) => dist2(x.pos, a.pos) - dist2(y.pos, a.pos)), f = l[(F.fired - 1) % Math.max(1, l.length)];
        g.fx('speed_lines', { actor: a }); g.sfx(S.sfx, { vol: 0.6 });
        if (f) { const d = flat(f.pos, a.pos), r = a.radius + f.radius + 0.4; // Step out from the foe so the landing spot stays on its side of any wall.
          const to = [f.pos[0], a.pos[1], f.pos[2]];
          if (g.world.push([...to], 0.1, a.height)) g.world.sweep(a.pos, to[0] + d[0] * r - a.pos[0], to[2] + d[2] * r - a.pos[2], a.radius, a.height);
          else { g.world.sweep(to, d[0] * r, d[2] * r, a.radius, a.height); a.pos = to; }
          g.world.contain(a.pos, a.radius); a.yaw = yawTo(a.pos, f.pos); a.anim(F.fired % 2 ? 'kick_high' : 'kick', { dur: 0.2, fade: 0.02 }); hit(f, { knock: F.fired === S.n ? 12 : 2, down: F.fired === S.n }); }
      }
    } else if (!F.fired && F.t > 0.28) {
      F.fired = 1; g.sfx(S.sfx); g.shake(0.5);
      if (S.kind === 'dash') { this.setState(a, 'dash'); a.base = 'charge_run'; g.fx(S.fx, { pos: [...a.pos], scale: 1.5 }); return; }
      g.fx(S.fx, { pos: S.kind === 'cone' ? a.eye : S.fx === 'shockwave' || S.fx === 'ground_crack' ? [...a.pos] : a.chest, actor: a, dir: F.dir, radius: S.r, scale: 1.6 });
      if (S.kind === 'volley') { const l = near(S.r); for (let i = 0; i < S.n; i++) { const f = l[i % Math.max(1, l.length)], an = a.yaw + (i - S.n / 2) * 0.3; this.shoot(a.chest, f ? f.chest : [a.pos[0] + Math.sin(an) * 10, a.pos[1] + 1, a.pos[2] + Math.cos(an) * 10], { kind: S.shot, src: a, dmg: S.dmg, hostile: false, home: f, speed: 18 + i * 2, delay: i * 0.06 }); } }
      else {
        for (const f of near(S.r)) if (S.kind !== 'cone' || Math.abs(wrap(yawTo(a.pos, f.pos) - a.yaw)) < 1.1 || dist2(a.pos, f.pos) < 2.5) hit(f, S.stun ? { knock: 3 } : { launch: 5 });
        if (S.kind === 'burst' || S.kind === 'cone') this.smashNear(a, S.r * 0.7, 3.2, 3);
        if (S.heal) { this.heal(S.heal); g.fx('sparkle', { actor: a, scale: 1.5 }); }
      }
    }
    if (F.t >= F.spEnd) this.endSpecial(a);
  }
  endSpecial(a) { a.effect('bigeyes', 0); a.emote('neutral'); if (a.base === 'charge_run') a.base = 'fight_idle'; this.g.cam.fovAdd = 0; a.vel[0] *= 0.3; a.vel[2] *= 0.3; this.setState(a, 'idle'); }

  // ------------------------------------------------------------ grab and throw
  tryGrab(a, mv, mag) {
    const g = this.g, F = a.f;
    const f = this.K.grab ? this.pick(a, mv, mag, U.grabRangeM) : null;
    let held = null;
    if (f && !f.f.arch.boss && f.f.arch.weight <= 1.6 && !f.f.puppet) {
      a.yaw = yawTo(a.pos, f.pos); this.unTele(f); this.setState(f, 'held'); f.stopAnim(); f.f.was = f.base; f.attach(a, [0, a.height * 0.95, 0.2], { base: 'carried' }); f.solid = false; held = f;
    } else {
      for (const p of g.props.values()) if ((p.throwable || (p.breakable && /crate|barrel|chair|sack|pumpkin|vase|stool|basket/.test(p.kind))) && !p.broken && p.visible && p.size[1] < 1.6 && dist2(p.pos, a.pos) < U.grabRangeM + a.radius) { held = p; break; }
      if (held) { if (held.col) { g.world.remove(held.col); held.col = null; } held.carried = true; }
    }
    if (!held) { if (!this.K.grab && this.enc) return this.startMove(a, this.K.heavy, mv, mag); a.anim('grab', { fade: 0.05 }); return; }
    this.setState(a, 'carry'); F.held = held; F.lunge = null; a.base = 'carry'; a.anim('lift', { dur: 0.3 }); g.sfx('grab'); g.event('grab', { actor: a, target: held });
  }
  carry(a, b, mv, mag) {
    const F = a.f, h = F.held; if (!h || h.removed || h.broken) return this.drop(a), this.setState(a, 'idle');
    if (h.rot) { h.pos = a.at(0, a.height + 0.05, 0.2); h.rot[1] = a.yaw; }
    if ((b && b !== 'special' && F.t > 0.15) || F.t > U.grabHoldSec) {
      F.buf = null; const t = this.foes(a).filter(f => f !== h).map(f => [f, dist2(a.pos, f.pos)]).filter(x => x[1] < 14).sort((x, y) => x[1] - y[1])[0];
      if (mag > 0.2) a.yaw = Math.atan2(mv[0], mv[2]);
      const tgt = this.pick(a, mv, mag, 12) || (mag > 0.2 ? null : t?.[0]); const aim = tgt && tgt !== h ? tgt : null; if (aim) a.yaw = yawTo(a.pos, aim.pos);
      const d = aim ? clamp(dist2(a.pos, aim.pos), 3, 14) : 9, T2 = d / U.throwMps + 0.15, v = [Math.sin(a.yaw) * d / T2, 0.5 * 20 * T2 - (h.pos[1] - a.pos[1]) / T2, Math.cos(a.yaw) * d / T2];
      this.drop(a); this.setState(a, 'attack'); Object.assign(F, { mv: MOVES.shove, hits: [], hi: 0, end: 0.4, cancel: 0.25, lunge: null });
      a.anim('hurl', { dur: 0.45, from: 0.3, fade: 0.04 }); this.g.sfx('throw');
      if (h.f) { this.setState(h, 'thrown'); h.vel = v; h.f.by = a; h.f.struck = new Set(); h.grounded = false; h.anim('thrown', { hold: true }); }
      else this.zones.push({ kind: 'toss', p: h, v, by: a, t: 0 });
    }
  }
  drop(a) {
    const h = a.f?.held; if (!h) return; a.f.held = null; if (a.base === 'carry') a.base = 'idle';
    if (h.f) { h.attach(null); h.solid = true; h.base = 'fight_idle'; if (h.alive) { this.setState(h, 'air'); h.vel = [0, 2, 0]; h.grounded = false; } }
    else { h.carried = false; h.pos = a.at(0, 0, 1.2); h.sync(); }
  }

  // ------------------------------------------------------------ damage
  damage(t, n, src, o = {}) {
    if (!t?.alive) return 0;
    const g = this.g, F = t.f || {}, me = t === g.player, mine = src && src === g.player;
    if (!o.remote) {
      if (t.invulnerable) return 0;
      if (F.inv > 0) { if (me && F.state === 'dodge' && F.t < U.perfectDodgeSec + 0.15) this.perfectDodge(t); return 0; }
      if (me) {
        n *= U.diffTaken[this.diff] * this.boost.taken * (g.auto ? 0.15 : 1) * (1 - this.mercy());
        if (U.on.lastSliver && t.hp < t.maxHp * U.lastSliverFrac) n *= U.lastSliverMul;
        if (U.on.lastSliver && n >= t.hp && t.hp > t.maxHp * 0.25) n = t.hp - 1;
      } else if (mine) {
        n *= this.boost.dmg;
        if (F.arch?.boss) n *= o.special ? U.bossSpecialMul : U.bossTakenMul;
        if (F.arch?.guard && F.state !== 'stun' && F.state !== 'recover' && F.state !== 'wind' && !o.special && Math.abs(wrap(yawTo(t.pos, src.pos) - t.yaw)) < 1.2) {
          if (o.heavy) { g.fx('clang', { pos: t.chest }); g.sfx('clang', { pos: t.pos }); this.stun(t, 1.2); g.toast('Guard broken!', 1); }
          else if (F.guarding || g.rand() < F.arch.guard) {
            F.guarding = true; F.guardT = 1.2; t.anim('block', { fade: 0.03 }); g.fx('clang', { pos: t.at(0, t.height * 0.6, 0.5) }); g.sfx('block', { pos: t.pos }); this.stop(50);
            if (src.f) { const d = flat(t.pos, src.pos); src.f.kv = [d[0] * 5, d[2] * 5]; }
            this.teach('guard', 'Blocked! Break shields with {heavy} or grab with {grab}.'); g.event('blocked', { target: t, src }); return 0;
          }
        }
        if (F.state === 'stun') n *= 1.3;
      }
    }
    const floor = t.hpFloor || 0, before = t.hp; t.hp = Math.max(Math.min(floor, before), t.hp - n); const dmg = before - t.hp;
    const dir = src?.pos ? flat(src.pos, t.pos) : [0, 0, 1];
    g.event('hit', { ...o, target: t, src, dmg, dir });
    t.flinch = { dir, k: o.heavy ? 1 : 0.6, seq: (t.flinch?.seq || 0) + 1 };
    if (!o.quiet) {
      const at = [lerp(t.pos[0], src?.pos?.[0] ?? t.pos[0], 0.25), t.chest[1], lerp(t.pos[2], src?.pos?.[2] ?? t.pos[2], 0.25)];
      g.fx(o.heavy ? 'hit_heavy' : F.arch?.gentle ? 'poof' : 'hit', { pos: at, dir, scale: clamp(t.height / 1.8, 0.5, 1.6) * U.hitFxScale });
      g.sfx(o.sfx && o.sfx !== 'clang' ? o.sfx : F.arch?.gentle ? 'squeaky' : o.heavy ? 'punch_heavy' : o.blade ? 'swish' : 'punch', { pos: t.pos, rate: 0.92 + g.rand() * 0.16 });
      if (o.blade) g.sfx('thud', { pos: t.pos, vol: 0.6 });
      t.effect('flash', U.flashK); F.flash = U.flashSec; if (!t.f) t.effect('flash', 0);
    }
    if (me) {
      this.combo = 0; this.power = Math.min(1, this.power + U.powerPerHurt); g.post.hurt = 0.55; g.postTarget.hurt = 0; g.shake(o.heavy ? 0.5 : 0.3);
      if (U.on.mercy) F.inv = U.mercyInvSec;
      if (t.hp > 0 && F.state !== 'special' && F.state !== 'dash') { this.drop(t); t.effect('glow', 0); this.setState(t, 'hurt'); F.lunge = F.mv = null; F.buf = null; const kn = o.knock || (o.heavy ? 9 : 5); F.kv = [dir[0] * kn, dir[2] * kn]; t.anim(o.heavy ? 'hit_heavy' : 'hit', { dur: 0.4, fade: 0.03 }); }
      if (this.enc) this.enc.hurt += dmg;
    } else if (t.f) {
      if (mine) { g.score(o.heavy ? 10 : 5, 'hit'); this.stop(o.heavy ? U.hitStopHeavyMs : U.hitStopLightMs); if (o.heavy) g.shake(0.28); }
      F.aggro = src; const A = F.arch, w = A.weight || 1, kn = (o.knock ?? 3) / w;
      if (t.hp > 0 && !F.puppet && F.state !== 'held') {
        F.poise = (F.poise || 0) + dmg;
        const breaks = (!A.armor && !(F.counter || (F.state === 'wind' && F.rip && !o.heavy))) || F.poise > t.maxHp * (A.boss ? 0.22 : 0.3) || (o.heavy && !A.boss && F.state !== 'wind');
        F.juggle = (F.juggle || 0) + 1;
        if (F.state === 'stun' && !o.launch) { /* stays dazed */ }
        else if (!A.armor && mine && !o.heavy && F.juggle > U.juggleLimit && F.state === 'stagger') { F.juggle = 0; this.setState(t, 'idle'); F.wait = 0; F.counter = true; }
        else if (breaks && F.state !== 'thrown') {
          F.poise = 0; this.unTele(t); F.kv = [dir[0] * kn, dir[2] * kn];
          if (A.boss) this.stun(t, 1.6);
          else if ((o.down || o.launch) && w < 3) { this.setState(t, 'air'); t.vel = [dir[0] * kn * 0.8, o.launch || 4.5, dir[2] * kn * 0.8]; t.grounded = false; t.anim(o.launch ? 'launched' : 'knockdown', { hold: true }); F.kv = [0, 0]; }
          else if (F.state !== 'air' && F.state !== 'down') { this.setState(t, 'stagger'); t.yaw = yawTo(t.pos, src?.pos || t.pos); t.anim(o.heavy ? 'hit_heavy' : 'hit', { dur: U.staggerSec + 0.1, fade: 0.03 }); }
        } else if (A.armor) { F.kv = [dir[0] * kn * 0.3, dir[2] * kn * 0.3]; }
      }
      if (A.boss && !F.phase && t.hp < t.maxHp * 0.5 && t.hp > 0) { F.phase = 1; g.event('bossPhase', { actor: t, phase: 1 }); this.bark(t, 'taunt', 1); g.intensity(1); }
    }
    if (t.hp <= 0) this.ko(t, src, { ...o, dir });
    return dmg;
  }
  mercy() { return U.on.adaptive && this.enc ? Math.min(U.adaptiveMaxFrac, (this.fails[this.enc.key] || 0) * 0.07) : 0; }
  stun(f, sec, how) { if (!f.f || f.f.hero || f.f.puppet || !f.alive) return; this.unTele(f); if (f.mount) return; this.setState(f, 'stun'); f.f.stunFor = sec; f.stopAnim(); f.base = how === 'sleep' ? 'sleep_stand' : 'stunned'; f.effect('dizzy', 1); f.emote(how === 'charm' ? 'love' : how === 'sleep' ? 'sleep' : 'dizzy'); f.speed = 0; }
  ko(t, src, o = {}) {
    const g = this.g; if (!t.alive) return; const F = t.f || {};
    if (t === g.player) this.drop(t);
    t.alive = false; t.hp = 0; t.speed = 0; t.effect('dizzy', 0); t.effect('glow', 0); t.effect('flash', 0);
    if (t.f) { this.unTele(t); if (t.mount) { t.attach(null); t.solid = true; } this.setState(t, 'ko'); }
    const dir = o.dir || (src?.pos ? flat(src.pos, t.pos) : [0, 0, 1]);
    g.event('ko', { target: t, src, remote: o.remote });
    if (t === g.player) {
      t.anim('ko', { hold: true }); g.sfx('ko'); g.cam.fovAdd = 0; t.effect('bigeyes', 0);
      if (this.enc) this.fails[this.enc.key] = (this.fails[this.enc.key] || 0) + 1;
      if (!this.enc?.spec.noFail) g.fail(this.enc?.spec.failText || 'You got knocked flat.');
      return;
    }
    if (F.arch?.gentle) { g.fx('poof', { pos: t.chest }); g.sfx('giggle', { pos: t.pos }); t.visible = false; F.gone = true; }
    else {
      t.base = 'idle'; t.anim(o.heavy || g.rand() < 0.4 ? 'ko_spin' : 'ko', { hold: true }); g.sfx('ko', { pos: t.pos }); g.fx('ko_stars', { pos: t.top, actor: t });
      const kn = 7 / Math.sqrt(F.arch?.weight || 1); F.kv = [dir[0] * kn, dir[2] * kn];
    }
    if (g.ui.boss?.actor === t) g.ui.boss = null;
    if (t.team === 'foe') {
      g.stats.kos++; g.score(F.arch?.boss ? 500 : 100, 'ko');
      if (src === g.player) { this.stop(U.hitStopKoMs); g.shake(0.35); }
      const e = this.enc;
      if (e?.spec.coins !== false && !F.arch?.gentle) g.spill(t.chest, F.arch?.boss ? 15 : 3);
      const p = g.player; if (p && e && !e.spec.external && e.spec.hearts !== false) { this.luck = (this.luck || 0) + U.heartChance * (p.hp < p.maxHp * 0.5 ? 1.8 : 0.6); if (g.rand() < this.luck) { this.luck = 0; g.pickup(t.pos, { kind: 'heart', heal: U.heartHeal, magnet: 3 }); } }
      if (e && !e.spec.external && !e.spec.until && !e.spec.survive && e.wave === e.waves.length - 1 && !e.queue.length && !e.waves[e.wave].until && !this.enemies.length && U.opts.cinematic && !g.quick) g.slowmo(U.finalSlowFrac, U.finalSlowSec, { now: true });
      else if (src === g.player && g.rand() < 0.25) this.bark(g.player, 'win', 0.6);
    }
  }
  revive(a, frac = 1) { a.alive = true; a.hp = Math.max(1, a.maxHp * frac); a.stopAnim(); a.visible = true; if (a.f) { a.f.inv = 1.5; this.setState(a, 'idle'); a.f.kv = [0, 0]; } a.anim('get_up', { dur: 0.6 }); }
  heal(n = 1e9) { const p = this.g.player; if (p?.alive) p.hp = Math.min(p.maxHp, p.hp + n); }

  // ------------------------------------------------------------ foes
  spawnFoe(d, i = 0) {
    const g = this.g, type = FOE[d.type] ? d.type : d.type ? (g.warn(`unknown foe ${d.type}`), 'pirate') : 'pirate', A = FOE[type];
    let a = d.actor ? g.actor(d.actor) : null;
    const cast = d.cast || (Array.isArray(A.cast) ? A.cast[i % A.cast.length] : A.cast);
    if (!a) a = g.spawn(d.id || `${type}${this.waveN}_${i}_${++g.seq}`, cast, d.at || [0, 0, 0], { name: d.name, scale: d.scale || A.scale, seed: i + 1 });
    a.team = d.team || (type === 'ally' ? 'hero' : type === 'bystander' ? 'neutral' : 'foe');
    a.stop(); a.stopAnim(); a.leader = null; a.faceTarget = null; if (a.mode !== 'ground' && !d.keepMode) a.mode = 'ground';
    a.type = type; a.hp = a.maxHp = d.hp || Math.round(A.hp * (type === 'ally' ? 1 : U.foeHpMul * U.diffHp[this.diff])); a.hpFloor = (d.floor || 0) * a.maxHp; if (type === 'ally') a.hpFloor = 1; a.alive = true; a.visible = true;
    if (type !== 'bystander') a.base = 'fight_idle';
    let atk = A.atk;
    if (type === 'ally') { const K = KIT[KIT_OF[a.cast]] || KIT.brawler; atk = K.moves.map(m => ({ ...A.atk[0], clip: MOVES[m].clip, blade: MOVES[m].blade, dmg: MOVES[m].dmg * 0.7 })); if (K.held && !a.held.handR) a.hold(K.held); }
    if (d.held || A.held) a.hold(d.held || A.held); if (A.offhand && !d.held) a.hold(A.offhand, 'handL');
    a.f = { state: 'idle', t: 0, def: d, arch: A, atk, inv: 0, puppet: !!d.puppet, passive: !!d.passive, wait: 0.5 + g.rand() * 1.0, kv: [0, 0], side: g.rand() < 0.5 ? 1 : -1, seen: 0, used: new Set(), phase: 0, home: [...a.pos], path: null, repath: 0 };
    a.ctrl = (act, dt) => this.controlFoe(act, dt);
    if (!this.fighters.includes(a)) this.fighters.push(a);
    if (d.boss || (A.boss && d.boss !== false)) g.ui.boss = { name: d.name || a.name, actor: a };
    g.event('foeSpawn', { actor: a });
    return a;
  }
  unTele(f) { if (f.f) { f.f.tele = null; f.f.token = false; } }
  tokens(ranged) { let n = 0; for (const f of this.fighters) if (f.alive && f.f.token && !!f.f.ranged === ranged) n++; return n; }
  onScreen(f) { const c = this.g.cam, fw = c.forward, d = flat(c.pos, f.pos); return fw[0] * d[0] + fw[2] * d[2] > 0.55; }

  controlFoe(a, dt) {
    const g = this.g, F = a.f, A = F.arch; F.t += dt;
    if (F.state === 'held') return true;
    if (F.state === 'air' || F.state === 'thrown' || (!a.alive && !a.grounded && F.flung)) return this.fly(a, dt), true;
    if (!a.alive) { this.slide(a, dt); if (!F.gone && !this.enc?.spec.keepFallen && !F.def.actor && !A.boss && F.t > (this.enc?.spec.external ? 2.5 : U.corpseSec)) { F.gone = true; g.fx('smoke_puff', { pos: a.chest, scale: 0.8 }); a.remove(); } return true; }
    if (F.puppet) return true;
    if (a.goal) return false;
    if (F.kv[0] || F.kv[1]) { this.g.world.sweep(a.pos, F.kv[0] * dt, F.kv[1] * dt, Math.min(a.radius, 0.9), a.height); F.kv[0] = damp(F.kv[0], 0, U.knockDecayK, dt); F.kv[1] = damp(F.kv[1], 0, U.knockDecayK, dt); if (Math.abs(F.kv[0]) + Math.abs(F.kv[1]) < 0.05) F.kv = [0, 0]; this.collide(a); }
    if (a.mode === 'ground') a.settle(dt);
    if (g.cine || g.state !== 'play') { a.speed = 0; return true; }
    switch (F.state) {
      case 'stagger': a.speed = 0; if (F.t > U.staggerSec) { this.setState(a, 'idle'); F.wait = Math.max(F.wait, 0.25); } return true;
      case 'down': a.speed = 0; if (F.t > U.downSec) { this.setState(a, 'recover'); F.rec = 0.6; a.anim('get_up', { dur: 0.6 }); } return true;
      case 'stun': a.speed = 0; if (F.t > F.stunFor) { a.effect('dizzy', 0); a.emote('neutral'); a.base = 'fight_idle'; this.setState(a, 'idle'); F.wait = 0.6; } return true;
      case 'recover': a.speed = approach(a.speed, 0, 20 * dt); if (F.t > F.rec) { this.setState(a, 'idle'); F.token = false; } return true;
    }
    if (F.passive || a.type === 'dummy') { a.speed = 0; return true; }
    if (A.flee) { const p = this.nearest({ team: 'x', pos: a.pos }, 6); if (p) this.walk(a, flat(p.pos, a.pos), 4.5, dt); else a.speed = 0; return true; }

    if (F.raid && F.state === 'idle') {
      const p = g.player;
      if (F.aggro === p || (p && dist2(p.pos, a.pos) < 3.2)) F.raid = null;
      else { const R = F.raid; if (dist2(a.pos, R.at) > R.r) { this.seek(a, R.at, F.def.speed || A.speed, dt); a.yaw = dampAngle(a.yaw, Math.atan2(a.moveDir[0], a.moveDir[2]), 8, dt); } else { a.speed = 0; a.yaw = dampAngle(a.yaw, yawTo(a.pos, R.at), 6, dt); if (!a.act && (F.wait -= dt) <= 0) { F.wait = 1.2; a.anim('shove'); g.sfx('thud', { pos: a.pos, vol: 0.4 }); } } this.separate(a); return true; }
    }
    let tgt = F.tgt;
    if (F.state === 'idle' || !tgt) {
      if (a.team === 'hero') tgt = this.pickFor(a);
      else tgt = F.def.hunt ? g.actor(F.def.hunt) || g.player : (F.aggro?.alive && F.aggro !== g.player && F.aggro.f && g.rand() < 0.002 ? F.aggro : (tgt && tgt !== g.player && tgt.alive && F.t < 4 ? tgt : g.player));
      if (a.team === 'foe' && !F.def.hunt && (!g.player?.alive)) tgt = this.nearest(a, 30);
      F.tgt = tgt;
    }
    if (!tgt || !tgt.alive || tgt.removed) { this.unTele(a); if (F.state !== 'idle') { this.setState(a, 'idle'); a.base = 'fight_idle'; } if (a.team === 'hero' && g.player && dist2(a.pos, g.player.pos) > 4) this.seek(a, g.player.pos, A.speed, dt); else a.speed = 0; return true; }
    const d = dist2(a.pos, tgt.pos), edge = d - a.radius - tgt.radius, ally = a.team === 'hero';
    F.seen = this.onScreen(a) ? F.seen + dt : 0;

    if (F.state === 'wind') {
      a.speed = 0; const at = F.at;
      if (F.t < F.wind * 0.65 && at.shape !== 'lob') { a.yaw = dampAngle(a.yaw, yawTo(a.pos, tgt.pos), 8, dt); }
      if (F.t < F.wind * 0.5 && (at.shape === 'lob' || at.shape === 'leap')) F.mark = [...tgt.pos];
      if (F.tele) { F.tele.u = clamp(F.t / F.wind); F.tele.yaw = a.yaw; F.tele.pos = at.shape === 'lob' || at.shape === 'leap' ? F.mark : a.pos; }
      if (F.t >= F.wind) this.foeStrike(a, tgt);
      return true;
    }
    if (F.state === 'rush') {
      const at = F.at; this.walk(a, F.dir, at.speed || 12, dt, true);
      if (!F.struck && dist2(a.pos, tgt.pos) < a.radius + tgt.radius + 0.5) { F.struck = true; this.foeHit(a, tgt, at); }
      if (F.t > F.rushT || F.blocked) { a.base = 'fight_idle'; a.speed = 0; if (at.dizzy && (F.blocked || !F.struck)) { this.stun(a, 2.2); g.fx('bonk', { pos: a.top }); g.sfx('bonk', { pos: a.pos }); g.shake(0.3); } else this.recover(a, at.rec); }
      return true;
    }
    if (F.state === 'leap') {
      const u = clamp(F.t / F.leapT); a.pos = [lerp(F.from[0], F.mark[0], u), lerp(F.from[1], F.mark[1], u) + 4 * u * (1 - u) * 1.8, lerp(F.from[2], F.mark[2], u)];
      if (u >= 1) { F.tele = null; g.fx(A.boss ? 'shockwave' : 'land_dust', { pos: [...a.pos], radius: F.at.r }); if (A.boss) { g.shake(0.4); g.sfx('land_heavy', { pos: a.pos }); } if (dist2(a.pos, tgt.pos) < F.at.r + tgt.radius * U.hurtboxFrac) this.foeHit(a, tgt, F.at); this.recover(a, F.at.rec); }
      return true;
    }

    // idle: choose spacing and whether to attack
    F.wait -= dt * (F.phase ? 1.35 : 1); if ((F.guardT -= dt) <= 0) F.guarding = false;
    a.yaw = dampAngle(a.yaw, yawTo(a.pos, tgt.pos), 9, dt);
    const speed = (F.def.speed || A.speed) * (F.phase ? 1.15 : 1);
    if (F.wait <= 0 && F.atk.length) {
      const opts = F.atk.filter(x => (x.phase || 0) <= F.phase && !(x.once && F.used.has(x)) && this.inRange(x, edge, d));
      if (opts.length) {
        const x = this.weighted(opts), ranged = x.shape === 'shot' || x.shape === 'lob';
        const p = g.player, lim = Math.max(1, U.diffTokens[this.diff] - (p && p.hp < p.maxHp * 0.3 ? 1 : 0));
        const ok = ally || tgt !== p || A.boss || !U.on.tokens || ((ranged ? this.tokens(true) < U.rangedTokens + (this.diff > 1 ? 1 : 0) : this.tokens(false) < lim) && (F.seen > U.offscreenGraceSec || F.wait < -2.5 || g.cam.mode !== 'follow'));
        if (ok && !(ranged && !ally && this.enc && this.enc.t < U.firstShotGraceSec)) { F.token = !ally && tgt === p; F.ranged = ranged; return this.windup(a, tgt, x), true; }
        F.wait = 0.3 + g.rand() * 0.5;
      }
    }
    if (A.blink && edge < 2 && (F.blinkT = (F.blinkT ?? 0) - dt) <= 0 && !ally) {
      F.blinkT = 5; const an = g.rand() * 6.28, to = g.world.spot([tgt.pos[0] + Math.sin(an) * 8, tgt.pos[1], tgt.pos[2] + Math.cos(an) * 8], a.radius);
      if (g.world.walkable(a.pos, to) || dist2(to, a.pos) > 3) { g.fx('poof', { pos: a.chest, color: '#b070ff' }); g.sfx('poof', { pos: a.pos, vol: 0.6 }); a.place(to); g.fx('poof', { pos: a.chest, color: '#b070ff' }); return true; }
    }
    const want = A.keep || (ally || F.wait <= 0 || A.boss ? 0.7 : U.circleM * (0.7 + (a.uid % 3) * 0.2));
    const gapNow = A.keep ? d : edge;
    if ((F.flip = (F.flip ?? 2) - dt) <= 0) { F.flip = 1.5 + g.rand() * 2.5; F.side = -F.side; if (!ally && !A.keep && g.rand() < 0.15 && edge > 2) a.anim('taunt'); }
    if (gapNow > want + 0.4) this.seek(a, tgt.pos, speed * (gapNow > 8 ? 1.25 : 1), dt);
    else if (A.keep && d < A.keep * 0.6) this.walk(a, flat(tgt.pos, a.pos), speed * 0.8, dt);
    else if (!ally && edge > 1.2 && !A.boss) { const r = flat(a.pos, tgt.pos); this.walk(a, [r[2] * F.side, 0, -r[0] * F.side], 1.3, dt); if (F.blocked) F.side = -F.side; }
    else a.speed = approach(a.speed, 0, 20 * dt);
    this.separate(a);
    return true;
  }
  pickFor(a) { let best = null, bs = 1e9; for (const f of this.enemies) { if (f.f.passive || !f.visible) continue; let s = dist2(a.pos, f.pos); for (const o of this.fighters) if (o !== a && o.team === 'hero' && o.f?.tgt === f) s += 5; if (f === this.target) s += 2; if (s < bs) { bs = s; best = f; } } return best; }
  inRange(x, edge, d) { switch (x.shape) { case 'arc': return edge < x.range * 0.8; case 'line': return edge < x.range * 0.85; case 'ring': return d < x.r * 0.8; case 'charge': return d > 3.5 && d < x.range; case 'leap': return d > 1.5 && d < x.range + 1; case 'summon': return true; default: return d < x.range && d > 2.5; } }
  weighted(l) { let s = l.reduce((n, x) => n + (x.once ? 5 : x.w || 1), 0) * this.g.rand(); for (const x of l) if ((s -= x.once ? 5 : x.w || 1) <= 0) return x; return l[0]; }
  collide(a) { const h = this.g.world.push(a.pos, Math.min(a.radius, 0.9), a.height); this.g.world.contain(a.pos, a.radius); return h; }
  walk(a, dir, v, dt, rush) {
    const ox = a.pos[0], oz = a.pos[2]; a.speed = rush ? v : approach(a.speed, v, 18 * dt); a.moveDir = dir;
    a.pos[0] += dir[0] * a.speed * dt; a.pos[2] += dir[2] * a.speed * dt;
    const h = this.collide(a); a.f.blocked = !!h && Math.hypot(a.pos[0] - ox, a.pos[2] - oz) < a.speed * dt * 0.4;
    if (!this.g.world.ground(a.pos[0], a.pos[1], a.pos[2]) || this.g.world.ground(a.pos[0], a.pos[1], a.pos[2]).y < a.pos[1] - 2) { a.pos[0] = ox; a.pos[2] = oz; a.f.blocked = true; }
  }
  seek(a, to, v, dt) {
    const F = a.f, g = this.g;
    if ((F.repath -= dt) <= 0) { F.repath = 0.8 + g.rand() * 0.6; F.path = g.world.walkable(a.pos, to, Math.min(a.radius, 0.5)) ? null : g.world.path(a.pos, to, Math.min(a.radius, 0.5)); }
    let w = to; if (F.path?.length) { while (F.path.length > 1 && dist2(a.pos, F.path[0]) < 0.6) F.path.shift(); w = F.path[0]; a.yaw = dampAngle(a.yaw, yawTo(a.pos, w), 8, dt); }
    this.walk(a, flat(a.pos, w), v, dt);
  }
  separate(a) { for (const o of this.fighters) if (o !== a && o.alive && !o.f?.hero && !o.mount) { const d = dist2(a.pos, o.pos), m = a.radius + o.radius; if (d < m) { const k = d > 1e-3 ? (m - d) * 0.5 / d : 0; if (k) { a.pos[0] += (a.pos[0] - o.pos[0]) * k; a.pos[2] += (a.pos[2] - o.pos[2]) * k; } else a.pos[0] += 0.05; } } }
  windup(a, tgt, x, quick) {
    const g = this.g, F = a.f, ally = a.team === 'hero';
    this.setState(a, 'wind'); F.rip = !!F.counter; F.juggle = 0; F.counter = false; F.at = x; F.used.add(x); F.mark = [...tgt.pos]; F.chainLeft = quick ? F.chainLeft : (x.chain || 1) - 1;
    F.wind = ally ? x.wind : quick ? 0.3 : x.wind * U.diffWindup[this.diff] * (F.phase ? 0.85 : 1) * (F.seen < 0.1 && tgt === g.player ? 1.4 : 1);
    a.speed = 0; a.anim(x.heavy || x.wind > 0.75 ? 'windup_heavy' : 'windup', { dur: F.wind, hold: true, fade: 0.08 });
    if (!ally) {
      F.tele = { shape: x.shape, pos: a.pos, yaw: a.yaw, r: x.r || a.radius + x.range + 0.4, len: x.range + a.radius, arc: x.arc, width: x.width || 1.2, u: 0, heavy: !!(x.heavy || x.shape !== 'arc') };
      if (x.shape === 'summon') F.tele = null;
      g.event('telegraph', { actor: a, shape: x.shape, wind: F.wind });
      if (x.heavy || F.arch.boss || x.shape !== 'arc') g.sfx(x.shape === 'shot' || x.shape === 'lob' ? (x.shot === 'arrow' ? 'sword_draw' : 'spell_cast') : 'charge', { pos: a.pos, vol: 0.5 });
      if (g.rand() < 0.12) this.bark(a, 'taunt', 1);
    }
  }
  recover(a, sec) { this.unTele(a); this.setState(a, 'recover'); a.f.rec = sec; a.f.wait = a.f.arch.gap * U.foeGapMul * (0.6 + this.g.rand() * 0.8); }
  foeHit(a, tgt, x) {
    const ally = a.team === 'hero', n = x.dmg * (a.f.def.dmgMul || 1) * (ally ? 1 : U.foeDmgMul) * (ally ? U.allyDmgMul * 1.6 : tgt === this.g.player ? 1 : 0.5);
    if (ally && tgt.f && !tgt.f.arch?.boss && this.g.rand() < 0.3) tgt.f.aggro = a, tgt.f.tgt = a;
    return this.damage(tgt, n, a, { heavy: !!x.heavy, knock: x.knock || (x.heavy ? 9 : 4), down: ally && x.heavy });
  }
  foeStrike(a, tgt) {
    const g = this.g, F = a.f, x = F.at, dir = [Math.sin(a.yaw), 0, Math.cos(a.yaw)], dmg = x.dmg * (F.def.dmgMul || 1) * U.foeDmgMul;
    const victims = () => (a.team === 'hero' ? this.enemies : this.fighters.filter(f => f.alive && f.team === 'hero'));
    F.tele = null;
    const meta = g.clip(x.clip);
    if (x.shape !== 'charge') a.anim(x.clip, { from: Math.max(0, (meta.hits[0] || 0.2) - 0.06), fade: 0.04 });
    switch (x.shape) {
      case 'arc': g.sfx(x.blade ? 'swish' : 'whoosh', { pos: a.pos, vol: 0.5 }); if (x.blade) g.fx('slash', { pos: a.at(0, a.height * 0.55, a.radius + 0.5), dir, actor: a });
        for (const v of victims()) if ((v === tgt || a.team !== 'hero') && this.inArc(a, v, x.range + 0.3 - v.radius * (1 - U.hurtboxFrac), x.arc)) this.foeHit(a, v, x); break;
      case 'line': for (const v of victims()) { const rx = v.pos[0] - a.pos[0], rz = v.pos[2] - a.pos[2], al = rx * dir[0] + rz * dir[2], sd = Math.abs(rx * dir[2] - rz * dir[0]); if (al > 0 && al < x.range + a.radius + 0.4 && sd < (x.width || 1.2) / 2 + v.radius * 0.6) this.foeHit(a, v, x); }
        if (x.fx) { g.fx(x.fx, { pos: [...a.pos], dir, to: madd(a.pos, dir, x.range), scale: 1.5 }); g.shake(0.35); g.sfx('crumble', { pos: a.pos }); } else g.sfx('swish', { pos: a.pos, vol: 0.5 }); break;
      case 'ring': g.fx(x.fx || 'shockwave', { pos: [...a.pos], radius: x.r, scale: x.r / 3 }); g.sfx(x.sfx || 'land_heavy', { pos: a.pos }); g.shake(0.4);
        for (const v of victims()) if (dist2(a.pos, v.pos) < x.r + v.radius * 0.5 && v.pos[1] - a.pos[1] < 0.8) this.foeHit(a, v, x); break;
      case 'charge': this.setState(a, 'rush'); Object.assign(F, { dir, rushT: (x.range + 2) / (x.speed || 12), struck: false, blocked: false }); a.base = 'charge_run'; g.fx('dust', { pos: [...a.pos] }); return;
      case 'leap': this.setState(a, 'leap'); F.from = [...a.pos]; F.leapT = 0.55; F.tele = { shape: 'leap', pos: F.mark, r: x.r, u: 1, heavy: true }; a.anim('leap', { dur: 0.55 }); return;
      case 'shot': { const n = x.n || 1, from = a.at(0, a.height * 0.65, a.radius + 0.3), base = yawTo(from, tgt.pos), D = Math.max(4, dist2(from, tgt.pos));
        for (let i = 0; i < n; i++) { const an = base + (i - (n - 1) / 2) * 0.22; this.shoot(from, [from[0] + Math.sin(an) * D, tgt.chest[1], from[2] + Math.cos(an) * D], { src: a, dmg, kind: x.shot, speed: x.speed || 16, pierce: true }); }
        g.sfx(x.shot === 'arrow' ? 'arrow' : 'magic', { pos: a.pos, vol: 0.6 }); break; }
      case 'lob': for (let i = 0; i < (x.n || 1); i++) { const an = i * 2.4 + g.rand(), m = i ? g.world.spot([F.mark[0] + Math.sin(an) * 3.5, F.mark[1], F.mark[2] + Math.cos(an) * 3.5]) : [...F.mark]; this.zones.push({ kind: 'lob', from: a.at(0, a.height * 0.8, 0.4), pos: m, r: x.r, t: -i * 0.15, dur: 1.0, dmg, by: a, shot: x.shot }); }
        g.sfx('throw', { pos: a.pos, vol: 0.6 }); break;
      case 'summon': for (let i = 0; i < x.n; i++) { const f = this.spawnFoe({ type: x.add, at: g.world.spot(a.at((i - 0.5) * 5, 0, -2), 0.5) }, i); g.fx('smoke_puff', { pos: f.chest }); this.enc?.list.push(f); } g.sfx('horn', { pos: a.pos }); break;
    }
    if (F.chainLeft > 0 && tgt.alive) { F.chainLeft--; return this.windup(a, tgt, x, true); }
    this.recover(a, x.rec);
  }
  fly(a, dt) {
    const g = this.g, F = a.f; a.speed = 0;
    a.vel[1] -= 20 * dt; for (let i = 0; i < 3; i++) a.pos[i] += a.vel[i] * dt;
    const wall = this.collide(a);
    if (F.state === 'thrown') {
      for (const o of this.foes(F.by)) if (o !== a && !F.struck.has(o) && dist2(o.pos, a.pos) < o.radius + a.radius + 0.3) { F.struck.add(o); this.damage(o, U.throwSplashDmg, F.by, { heavy: true, knock: 8, down: true }); this.bump(); }
      this.smashNear(a, 0.8, 3.2, 3);
      if (wall) { a.vel[0] *= -0.2; a.vel[2] *= -0.2; g.fx('bonk', { pos: a.chest }); }
    }
    const gr = g.world.ground(a.pos[0], a.pos[1] + 0.5, a.pos[2]);
    if (a.pos[1] < g.world.killY) { a.hpFloor = this.enc?.spec.external ? a.hpFloor : 0; if (a.hpFloor) { a.place(F.home); this.setState(a, 'idle'); } else this.ko(a, F.by || g.player); return; }
    if (gr && a.pos[1] <= gr.y && a.vel[1] < 0) {
      a.pos[1] = gr.y; a.grounded = true; const thrown = F.state === 'thrown'; a.vel = [0, 0, 0]; F.flung = false;
      g.fx('land_dust', { pos: [...a.pos], surface: gr.mat }); g.sfx('body_fall', { pos: a.pos, vol: 0.7 });
      if (!a.alive) return;
      this.setState(a, 'down');
      if (thrown) { this.damage(a, U.throwDmg, F.by, { heavy: true, knock: 0 }); this.bump(); if (a.alive) { this.setState(a, 'down'); a.anim('knockdown', { hold: true, from: 0.6 }); } }
    }
  }

  // ------------------------------------------------------------ projectiles
  // o: {speed, src, dmg, kind, hostile, arc, home, delay}
  shoot(from, to, o = {}) {
    const sp = o.speed || 16, D = Math.max(0.1, dist(from, to)), dir = norm(sub(to, from));
    const s = { id: ++this.g.seq, pos: [...from], from: [...from], to: [...to], vel: madd([0, 0, 0], dir, sp), t: 0, life: o.life || (o.pierce ? Math.min(2.5, (D + 12) / sp) : D / sp), alive: true, kind: 'magic', hostile: true, ...o };
    this.shots.push(s); this.g.event('shot', { shot: s }); return s;
  }
  stepShots(dt) {
    const g = this.g, p = g.player;
    for (const s of this.shots) {
      if (s.delay > 0) { s.delay -= dt; continue; }
      s.t += dt;
      if (s.home?.alive) { const sp = Math.hypot(...s.vel); s.vel = madd([0, 0, 0], norm(sub(s.home.chest, s.pos)), sp); s.life = Math.max(s.life, s.t + 0.05); if (s.t > 3) s.life = 0; }
      const step = Math.hypot(...s.vel) * dt; let end = s.t >= s.life;
      if (s.pierce && step > 0 && g.world.raycast(s.pos, norm(s.vel), step)) end = true;
      s.pos = s.arc && !s.home ? (() => { const u = clamp(s.t / s.life); return [lerp(s.from[0], s.to[0], u), lerp(s.from[1], s.to[1], u) + s.arc * 4 * u * (1 - u), lerp(s.from[2], s.to[2], u)]; })() : madd(s.pos, s.vel, dt);
      if (s.dmg) {
        if (s.hostile) { if (p?.alive && dist2(p.pos, s.pos) < p.radius * U.hurtboxFrac + 0.25 && s.pos[1] > p.pos[1] - 0.2 && s.pos[1] < p.pos[1] + p.height + 0.2) { if (this.damage(p, s.dmg, s.src) > 0 || p.f?.state !== 'dodge') end = true; } }
        else { const f = s.home?.alive ? s.home : this.enemies.find(f => dist(f.chest, s.pos) < f.radius + 0.6); if (f && dist(f.chest, s.pos) < f.radius + 0.8) { this.damage(f, s.dmg, s.src, { heavy: true, knock: 7, down: true, special: true }); end = true; } }
      }
      if (end) { s.alive = false; if (s.fx !== false) g.fx(s.fx || SHOT_FX[s.kind] || 'hit', { pos: s.pos, scale: 0.7 }); if (s.dmg || s.sound) g.sfx(SHOT_SFX[s.kind] || 'thud', { pos: s.pos, vol: 0.5 }); s.onHit?.(g, s); }
    }
    if (this.shots.some(s => !s.alive)) this.shots = this.shots.filter(s => s.alive);
    for (const z of this.zones) {
      z.t += dt;
      if (z.kind === 'lob' && z.t >= z.dur) {
        z.done = true; g.fx(z.shot === 'rock' ? 'debris' : z.shot === 'fire' ? 'explosion' : 'magic_burst', { pos: [...z.pos], radius: z.r, scale: z.r / 2 }); g.sfx(z.shot === 'fire' ? 'explosion' : z.shot === 'rock' ? 'stone_break' : 'zap', { pos: z.pos, vol: 0.7 }); g.shake(0.25);
        if (p?.alive && dist2(p.pos, z.pos) < z.r + p.radius * 0.4 && Math.abs(p.pos[1] - z.pos[1]) < 2) this.damage(p, z.dmg, z.by, { heavy: true });
      } else if (z.kind === 'toss') {
        const q = z.p; z.v[1] -= 20 * dt; for (let i = 0; i < 3; i++) q.pos[i] += z.v[i] * dt; q.rot[0] += dt * 9;
        const f = this.foes(z.by).find(f => dist2(f.pos, q.pos) < f.radius + 0.7 && q.pos[1] < f.pos[1] + f.height), gr = g.world.ground(q.pos[0], q.pos[1] + 0.5, q.pos[2]);
        if (f || (gr && q.pos[1] <= gr.y) || z.t > 3 || g.world.push([...q.pos], 0.3, 0.5)) {
          z.done = true; for (const o of this.foes(z.by)) if (dist2(o.pos, q.pos) < 2.2) { this.damage(o, U.throwDmg, z.by, { heavy: true, knock: 8, down: true }); this.bump(); }
          if (gr) q.pos[1] = Math.max(q.pos[1], gr.y); q.rot[0] = 0; if (q.breakable) q.destroy({ dir: norm(z.v) }); else { q.sync(); g.sfx('thud', { pos: q.pos }); }
        }
      }
    }
    if (this.zones.some(z => z.done)) this.zones = this.zones.filter(z => !z.done);
  }

  // ------------------------------------------------------------ encounters
  brawl(spec = {}) {
    const g = this.g, p = g.player; if (!p) throw new Error('g.brawl needs a hero');
    const cur = this.kitName;
    if (spec.kit || !this.K?.moves || cur === 'explore') this.possess(p, { ...this.opts, kit: spec.kit || this.kitFor(p), hp: spec.hp || this.opts.hp, keepHp: spec.keepHp });
    if (!this.fighters.includes(p)) this.fighters.push(p);
    g.control('walk'); p.sneak = false;
    const waves = spec.waves || [{ foes: spec.foes || [] }];
    const enc = this.enc = { spec, wave: -1, t: 0, wt: 0, waves, list: [], queue: [], gapT: 0, spawnT: 0, hurt: 0, key: `${g.chapter?.id}:${g.beat}`, total: 0 };
    if (spec.text) g.objective(spec.text, null, { hint: spec.hint });
    const music0 = g.musicId, level0 = g.musicLevel; if (spec.music) g.music(spec.music, { level: 0.9 }); else if (!spec.external && music0 !== 'none') g.intensity(Math.max(g.musicLevel, 0.9));
    (spec.allies || []).forEach((d, i) => { const def = typeof d === 'string' || d.uid ? { actor: d } : d; if (def.actor && !g.actor(def.actor)) return g.warn(`unknown ally ${def.actor}`); this.spawnFoe({ type: 'ally', ...def }, 100 + i); });
    const expand = w => (w.foes || []).flatMap(f => Array.from({ length: f.n || 1 }, (_, k) => {
      const many = Array.isArray(f.at) && (Array.isArray(f.at[0]) || typeof f.at[0] === 'string');
      let at = many ? f.at[k % f.at.length] : f.at;
      if (at == null) { const an = g.rand() * 6.28; at = g.world.spot([p.pos[0] + Math.sin(an) * 9, p.pos[1], p.pos[2] + Math.cos(an) * 9], 0.6); }
      else if ((many && k >= f.at.length) || (!many && k)) { const c = g.where(at).pos; at = g.world.spot([c[0] + Math.sin(k * 2.4) * 2, c[1], c[2] + Math.cos(k * 2.4) * 2], 0.5); }
      return { ...f, at, id: f.n > 1 ? undefined : f.id };
    }));
    const admit = all => { let i = enc.list.length; while (enc.queue.length && (all || this.enemies.length < (spec.max || U.maxActive))) { const f = this.spawnFoe(enc.queue.shift(), i++); enc.list.push(f); if (!all) { g.fx('smoke_puff', { pos: f.chest }); break; } if (!g.quick && i >= (spec.max || U.maxActive)) break; } };
    enc.add = (defs) => { const l = expand({ foes: [].concat(defs) }); enc.queue.push(...l); enc.total += l.length; };
    enc.spawn = d => { const f = this.spawnFoe(d, enc.list.length); enc.list.push(f); return f; };
    const next = () => {
      enc.wave++; enc.wt = 0; this.waveN++; const w = waves[enc.wave];
      enc.list = enc.list.filter(f => f.alive && !f.removed); enc.queue.push(...expand(w)); enc.total = enc.queue.length + this.enemies.length; admit(true);
      if (w.text) g.objective(w.text); if (waves.length > 1 && enc.wave > 0 && spec.banners !== false) { g.banner(w.title || `Wave ${enc.wave + 1}`, w.sub || '', 1.8); g.sfx('drumroll', { vol: 0.5 }); }
      w.start?.(g, enc); g.event('wave', { index: enc.wave });
      const f = this.enemies[0]; if (f) this.bark(f, 'taunt', 0.8);
    };
    next();
    this.teach('fight', '{attack} to strike, {heavy} for a heavy blow, {dodge} to roll away.');
    g.cam.assist = (c, a, rdt) => { if (c.idleLook < 1.5 || !rdt || g.auto) return; const f = this.target?.alive ? this.target : this.nearest(a, 14); if (f && !this.onScreen(f)) c.yaw = dampAngle(c.yaw, yawTo(a.pos, f.pos), 1.8, rdt); };
    return g.task(dt => {
      enc.t += dt; enc.wt += dt; const w = waves[enc.wave];
      if (enc.queue.length && (enc.spawnT -= dt) <= 0) { enc.spawnT = U.spawnGapSec; admit(false); }
      const alive = this.enemies; g.cam.group = alive; spec.update?.(g, enc, dt); w.update?.(g, enc, dt);
      if (this.enc !== enc) return false;
      if (enc.t > 6 && this.power >= U.specialCost && alive.length) this.teach('special', `Your power is ready! Press {special} for ${this.K.special.label}.`);
      if (g.quick && !spec.external && enc.wt > 1.2) { for (const f of alive) { if (spec.until || w.until) { const n = f.hp - Math.max(f.hpFloor, f.maxHp * 0.05); if (n > 0) this.damage(f, n, p, { remote: true, quiet: true }); } else { f.hpFloor = 0; this.ko(f, p); } } }
      if (spec.until?.(g, enc)) return { value: 'done' };
      if (spec.survive && enc.t >= g.dur(spec.survive, 2)) return { value: 'done' };
      const cleared = w.until ? w.until(g, enc) : !spec.until && !spec.survive && this.enemies.length === 0 && !enc.queue.length;
      if (cleared) {
        if (enc.wave + 1 < waves.length) { if ((enc.gapT += dt) < (g.quick ? 0 : U.waveGapSec)) return false; enc.gapT = 0; w.end?.(g, enc); next(); }
        else { if (!w.until && (enc.gapT += dt) < (g.quick ? 0 : 0.9)) return false; w.end?.(g, enc); return { value: 'done' }; }
      }
      return false;
    }, { kind: 'brawl', bot: inp => this.bot(inp), end: () => {
      this.enc = null; g.ui.boss = null; g.cam.group = null; g.cam.assist = null; g.cam.fovAdd = 0; this.shots = []; this.zones = []; this.combo = 0; if (spec.text) g.ui.objective = '';
      this.drop(p); if (p.f) { this.rest(p); p.effect('bigeyes', 0); p.effect('glow', 0); }
      for (const f of this.fighters) if (f !== p && !f.removed) {
        f.effect('dizzy', 0); f.effect('flash', 0); if (f.mount) f.attach(null);
        if (f.alive) { if (spec.keep || f.team === 'hero' || f.f?.def.actor || f.f?.def.keep) { const back = f.f?.def.actor && f.team === 'hero'; f.ctrl = null; f.f = null; f.base = 'idle'; f.speed = 0; f.solid = true; f.stopAnim(); f.emote('neutral'); if (back) { f.team = 'neutral'; if (spec.follow !== false) f.follow(p); } } else { g.fx('smoke_puff', { pos: f.chest }); f.remove(); } }
        else if (!spec.keepFallen && !f.f?.def.actor) f.remove(); else f.ctrl = null;
      }
      this.fighters = []; if (p.base === 'fight_idle') p.base = 'idle';
      if (spec.music && spec.restoreMusic !== false && g.musicId === spec.music) g.music(music0, { level: level0 }); else if (!spec.music && !spec.external && g.musicId === music0) g.intensity(level0);
      if (!spec.external && g.state === 'play') { g.score(Math.round(200 * (p.hp / p.maxHp)), 'brawl'); g.event('brawlWon', { hurt: enc.hurt, t: enc.t }); }
    } }).then(r => ({ won: true, hurt: enc.hurt, time: enc.t, r }));
  }
  teach(id, text) { if (this.taught.has(id) || !U.opts.hints || this.g.auto || this.opts.noTeach) return; this.taught.add(id); this.g.hint(text, 5); }
  bark(a, kind, chance = 1) {
    const g = this.g; if (!a || this.barkT > 0 || g.rand() > chance || this.enc?.spec.barks === false) return;
    const who = a.data.voice || a.cast, l = BARK[`${who}_${kind}`] || BARK[`${a.type}_${kind}`]; if (!l) return;
    const id = g.rand.pick(l); if (g.bark(id, BARKS[id], { actor: a })) this.barkT = 5 + g.rand() * 4;
  }

  // ------------------------------------------------------------ autopilot
  bot(inp) {
    const g = this.g, p = g.player; if (!p?.alive || !p.f) return; const F = p.f;
    let f = null, bd = 1e9; for (const e of this.enemies) { if (e.f.passive && this.enemies.some(x => !x.f.passive)) continue; const d = dist2(p.pos, e.pos) + (e.hpFloor && e.hp <= e.hpFloor + 0.01 ? 50 : 0); if (d < bd) { bd = d; f = e; } }
    if (!f) return;
    const d = dist2(p.pos, f.pos), edge = d - p.radius - f.radius; g.cam.yaw = dampAngle(g.cam.yaw, yawTo(p.pos, f.pos), 4, g.rdt);
    this.botClock = (this.botClock || 0) + g.rdt;
    const threat = this.enemies.find(e => e.f.state === 'wind' && e.f.wind - e.f.t < 0.15 && dist2(e.pos, p.pos) < 5 && (e.f.arch.armor || e.f.at.heavy));
    if (threat && F.cool <= 0) { const r = flat(threat.pos, p.pos); g.setMove(r[2], -r[0]); inp.tap('dodge'); return; }
    const z = this.zones.find(z => z.kind === 'lob' && dist2(z.pos, p.pos) < z.r + 0.5); if (z) { const r = flat(z.pos, p.pos); g.setMove(r[0], r[2]); return; }
    if (edge > 1.0) {
      this.botNav ||= {}; if (this.botNav.f !== f) this.botNav = { f };
      if (g.world.walkable(p.pos, f.pos, 0.4) || d < 3) { const r = flat(p.pos, f.pos); g.setMove(r[0], r[2]); } else { const q = g.quick; g.quick = false; g.botWalk(f, this.botNav); g.quick = q; }
    } else if (Math.floor(this.botClock * 7) !== this.botTick) {
      this.botTick = Math.floor(this.botClock * 7);
      const close = this.enemies.filter(e => dist2(e.pos, p.pos) < 6).length;
      inp.tap(this.power >= U.specialCost && (close > 1 || f.f.arch.boss || this.power > 0.95) ? 'special' : f.f.guarding || f.f.arch.guard || this.botTick % 6 === 0 ? 'heavy' : 'attack');
    }
    // Never let an unattended run stall.
    if (f.hp < (f.botHp ?? 1e9)) { f.botHp = f.hp; this.botT = 0; }
    if ((this.botT += g.rdt) > 8) { this.botT = 0; if (this.enc?.spec.until || this.enc?.spec.external) this.damage(f, f.maxHp * 0.25, p, { remote: !this.enc.spec.external, heavy: true, special: true }); else { f.hpFloor = 0; this.ko(f, p); } }
  }
  game(kind, o = {}) { const G = GAMES[kind]; if (!G) { this.g.warn(`unknown game ${kind}`); return this.g.promise(r => r({ won: true, score: 1 })); } return G(this.g, o, this); }

  update(dt, rdt = dt) {
    const g = this.g, p = g.player;
    if (this.shots.length || this.zones.length) this.stepShots(dt);
    for (const f of this.fighters) if (f.f?.flash > 0 && (f.f.flash -= rdt) <= 0) f.effect('flash', 0);
    if (this.fighters.length > 24) this.fighters = this.fighters.filter(f => !f.removed);
    if (this.combo && (this.comboT -= dt) <= 0) this.combo = 0;
    this.barkT -= dt;
    if (p && (this.enc || this.opts?.hud) && this.K) {
      const K = this.K, h = this.hud ||= {};
      h.hp = clamp(p.hp / p.maxHp); h.power = this.power; h.ready = this.power >= U.specialCost; h.combo = this.combo; h.foes = this.enemies.length + (this.enc?.queue.length || 0); h.cost = U.specialCost;
      if (h.kit !== K) { h.kit = K; h.touch = K.moves ? ['attack', 'heavy', 'dodge', 'special', 'jump', ...(K.grab ? ['grab'] : [])] : ['jump']; h.labels = K.label ? { special: K.label } : null; }
    } else this.hud = null;
  }
}
