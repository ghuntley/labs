// Sword fights: read the wind-up, parry or dodge, punish the recovery.
import { T, FEEL } from './tuning.js';
import { Sim } from './sim.js';
import { clamp, approach, damp, dampAngle, wrap } from './util.js';

// hp, speed, aggression, moves, guard chance
const KINDS = {
  swordsman: { who: 'swordsman', name: 'Neo-traditionalist', hp: 650, sp: 1, gap: 1.0, moves: ['cut', 'cut', 'heavy', 'thrust', 'combo'], guard: 0.5, weapon: 'katana', boss: true },
  clint: { who: 'clint', name: 'Clint', hp: 520, sp: 0.95, gap: 1.0, moves: ['cut', 'scroll', 'heavy', 'scroll'], guard: 0.4, weapon: 'scroll', boss: true },
  dummy: { who: 'dummy', name: 'Post', hp: 70, sp: 0, gap: 2.6, moves: ['cut'], guard: 0, weapon: 'bat' },
  brawler: { who: 'brawler', name: 'Brawler', hp: 120, sp: 0.95, gap: 1.3, moves: ['cut', 'heavy'], guard: 0.2, weapon: 'bat' },
  brawler2: { who: 'heavy', name: 'Brawler', hp: 105, sp: 1, gap: 1.3, moves: ['cut', 'thrust'], guard: 0.15, weapon: 'machete' },
  boarder: { who: 'boarder', name: 'Boarder', hp: 110, sp: 1.15, gap: 1.2, moves: ['cut', 'thrust', 'combo'], guard: 0.15, weapon: 'machete' },
  wirehead: { who: 'wirehead', name: 'Wirehead', hp: 120, sp: 0.9, gap: 1.1, moves: ['cut', 'heavy'], guard: 0, weapon: '' },
  thrower: { who: 'raven', name: 'Raven', hp: 9999, sp: 1, gap: 1.5, moves: ['spear'], guard: 1, weapon: 'spear', ranged: true },
  vine: { who: 'vine', name: 'Hops', hp: 30, sp: 0, gap: 99, moves: [], guard: 0, weapon: '' },
  raven: { who: 'raven', name: 'Raven', hp: 800, sp: 1.15, gap: 0.9, moves: ['cut', 'combo', 'heavy', 'thrust', 'spear'], guard: 0.5, weapon: 'knife', boss: true },
  raven2: { who: 'raven', name: 'Raven', hp: 560, sp: 1.05, gap: 1.0, moves: ['cut', 'combo', 'heavy', 'thrust'], guard: 0.45, weapon: 'knife', boss: true },
};
const FIGHTS = {
  swordsman: { waves: [['swordsman']], r: 7 },
  clint: { waves: [['clint']], r: 7, timer: 100 },
  drill: { waves: [['dummy', 'dummy'], ['dummy', 'dummy', 'dummy']], r: 4, weapon: 'rebar' },
  spears: { waves: [['vine', 'vine', 'vine'], ['vine', 'vine', 'vine'], ['vine', 'vine']], r: 7, thrower: true, parries: 4 },
  brawlers: { waves: [['brawler', 'brawler2'], ['brawler', 'brawler2', 'brawler']], r: 6 },
  boarders: { waves: [['boarder', 'boarder'], ['boarder', 'boarder', 'boarder'], ['boarder', 'boarder']], r: 5.5 },
  wireheads: { waves: [['wirehead', 'wirehead'], ['wirehead', 'wirehead', 'wirehead'], ['wirehead', 'wirehead']], r: 5.5 },
  raven: { waves: [['raven']], r: 8 },
};
// reach, damage, windup multiplier, unblockable, lunge
const MOVES = {
  cut: { reach: 2.5, dmg: 12, w: 1, arc: 1.1 },
  combo: { reach: 2.5, dmg: 9, w: 0.9, arc: 1.1, again: 2 },
  heavy: { reach: 3, dmg: 22, w: 1.5, arc: 0.7, red: true },
  thrust: { reach: 5.5, dmg: 16, w: 1.25, arc: 0.35, red: true, lunge: true },
  spear: { reach: 30, dmg: 12, w: 1.2, arc: 3, shoot: true },
  scroll: { reach: 9, dmg: 14, w: 1.9, arc: 0.6, red: true, gaze: true },
};

export class Duel extends Sim {
  constructor(beat, o = {}) {
    super(beat, o);
    const key = this.p.foe || 'swordsman';
    this.F = FIGHTS[key] || FIGHTS.swordsman; this.rad = this.F.r;
    this.weapon = this.p.weapon || this.F.weapon || 'katana';
    this.me = { x: 0, z: Math.min(3, this.rad - 1), vx: 0, vz: 0, a: Math.PI, kx: 0, kz: 0, st: 'idle', t: 0, chain: 0, chainT: 0, guardT: 9, dodgeCd: 0 };
    this.camYaw = 0; this.focus = 0; this.fury = 0; this.wave = -1; this.foes = []; this.spears = []; this.waveT = 0.8; this.nid = 0; this.deflects = 0;
    this.waves = this.quick ? this.F.waves.slice(0, 1) : this.F.waves;
    this.need = this.F.parries ? (this.quick ? 1 : this.F.parries) : 0;
    if (this.F.thrower) { this.thrower = this.spawn('thrower', 0, -this.rad - 3); }
    this.timer = this.F.timer ? this.F.timer * (this.D.tele) + this.ease * 40 : 0;
    this.scale = this.D.hp * (1 - this.ease * 0.5) * (this.quick ? 0.4 : 1);
    this.next();
    this.allHp = this.waves.flat().reduce((a, k) => a + this.kind(k).hp * this.scale, 0);
  }
  kind(k) { return k === 'raven' && this.weapon === 'razor' ? KINDS.raven2 : KINDS[k]; }
  spawn(k, x, z) {
    const K = this.kind(k), hp = K.hp * (K.ranged ? 1 : this.scale);
    return { id: this.nid++, k, K, who: K.who, x, z, vx: 0, vz: 0, kx: 0, kz: 0, a: 0, hp, max: hp, st: 'wait', t: 0.6 + this.R() * K.gap * 0.7, T: 1, move: null, side: this.R() < 0.5 ? 1 : -1, hits: 0, phase: 1 };
  }
  next() {
    this.wave++;
    const w = this.waves[this.wave];
    this.foes = this.foes.filter(f => f.st === 'down' && f.t < 3);
    w.forEach((k, i) => { const a = Math.PI + (i - (w.length - 1) / 2) * 1.1 + (this.wave % 2) * 0.6, r = this.rad * 0.7; this.foes.push(this.spawn(k, Math.sin(a) * r, Math.cos(a) * r)); });
    if (this.wave > 0) { this.heal(25); this.emit('wave', { n: this.wave + 1, of: this.waves.length }); }
  }
  verbs() { return ['Strike', 'Dodge', 'Parry']; }
  get alive() { return this.foes.filter(f => f.st !== 'down'); }
  target() {
    let best = null, bs = 1e9;
    for (const f of this.alive) { const s = Math.hypot(f.x - this.me.x, f.z - this.me.z) - (f.st === 'wind' ? 2 : 0); if (s < bs) { bs = s; best = f; } }
    return best || (this.thrower && this.deflects < this.need ? this.thrower : null);
  }

  step(dt, I) {
    const me = this.me, tgt = this.tgt = this.target();
    me.t -= dt; me.chainT -= dt; me.guardT += dt; me.dodgeCd -= dt;
    if (this.fury > 0) this.fury -= dt;
    if (this.timer) { this.timer -= dt; if (this.timer <= 0) { this.timer = 0; if (!this.god) return this.lose('The scroll was opened'); } }

    const sy = Math.sin(this.camYaw), cy = Math.cos(this.camYaw);
    let mx = I.x * cy - I.y * sy, mz = -I.x * sy - I.y * cy; const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }

    // guard: a fresh press opens the parry window
    if (I.pc) { this.take('c'); if (me.st !== 'dodge' && me.st !== 'hurt') { me.guardT = 0; if (me.st === 'strike' && me.hitDone || me.st === 'idle' || me.st === 'charge') { me.st = 'guard'; this.emit('guard'); } } }
    if (me.st === 'guard' && !I.c && me.guardT > T.parryWindowMs / 1000) me.st = 'idle';
    if (me.st === 'idle' && I.c) me.st = 'guard';

    const free = me.st === 'idle' || me.st === 'guard' || (me.st === 'strike' && me.hitDone);
    if (this.buf === 'b' && me.dodgeCd <= 0 && me.st !== 'dodge' && (free || me.st === 'charge' || me.st === 'strike')) {
      this.take('b');
      const l = ml > 0.1 ? Math.hypot(mx, mz) : 1;
      me.dx = ml > 0.1 ? mx / l : -Math.sin(me.a); me.dz = ml > 0.1 ? mz / l : -Math.cos(me.a);
      me.st = 'dodge'; me.t = T.dashS + 0.06; me.dodgeAt = this.t; me.dodgeCd = T.dashCooldownS * 0.8; this.emit('dash');
    }
    // the next link of a chain waits out most of the recovery; the press stays buffered
    if (this.buf === 'a' && free) { if (me.st === 'strike' && me.t > me.rec * T.chainCancelFrac) this.bufT = Math.max(this.bufT, 0.05); else { this.take('a'); this.strike(); } }
    // holding after a light strike charges a heavy one
    if (me.st === 'strike' && me.hitDone && I.a && !me.heavy && (me.held = (me.held || 0) + dt) > 0.22) { me.st = 'charge'; me.t = T.heavyWindupS; me.held = 0; this.emit('charge'); }
    if (!I.a) me.held = 0;

    let sp = T.duelMps * (this.fury > 0 ? 1.2 : 1);
    switch (me.st) {
      case 'dodge': me.vx = me.dx * T.dashMps * 0.8; me.vz = me.dz * T.dashMps * 0.8; if (me.t <= 0) { me.st = 'idle'; me.vx *= 0.3; me.vz *= 0.3; } break;
      case 'charge': sp *= 0.3; if (me.t <= 0) this.strike(true); break;
      case 'strike':
        // a whiffed swing doesn't root you in place
        sp = me.hitDone && me.whiff ? sp * 0.8 : 0;
        if (!me.hitDone && me.t <= me.rec) this.land();
        if (me.t <= 0) me.st = 'idle';
        break;
      case 'hurt': sp = 0; if (me.t <= 0) me.st = 'idle'; break;
      case 'guard': sp *= 0.45; break;
    }
    if (me.st !== 'dodge') { const r = T.duelMps / T.accelS * 1.2 * dt; me.vx = approach(me.vx, mx * sp, r); me.vz = approach(me.vz, mz * sp, r); }
    if (tgt && me.st !== 'dodge' && !(me.st === 'strike' && me.hitDone)) {
      const want = Math.atan2(tgt.x - me.x, tgt.z - me.z);
      me.a = dampAngle(me.a, want, me.st === 'strike' ? 30 : 12, dt);
    } else if ((!tgt || (me.st === 'strike' && me.hitDone && me.whiff)) && ml > 0.1) me.a = dampAngle(me.a, Math.atan2(mx, mz), 12, dt);
    this.slide(me, dt);

    for (const f of this.foes) this.think(f, dt);
    if (this.thrower) this.think(this.thrower, dt);
    for (const s of this.spears) this.flySpear(s, dt);
    this.spears = this.spears.filter(s => !s.dead || (s.dead += dt) < 0.6);
    if (this.over) return;

    const left = this.alive.reduce((a, f) => a + f.hp, 0) + this.waves.slice(this.wave + 1).flat().reduce((a, k) => a + this.kind(k).hp * this.scale, 0);
    this.progress = clamp(Math.max(1 - left / this.allHp, 0) * (this.need ? 0.6 : 1) + (this.need ? 0.4 * Math.min(1, this.deflects / this.need) : 0), 0, 0.99);
    if (!this.alive.length) {
      if (this.wave < this.waves.length - 1) { if ((this.waveT -= dt) <= 0) { this.waveT = 1.2; this.next(); } }
      else if (this.deflects >= this.need) { this.add(500 + this.hp * 5); this.emit('victory'); this.endDelay = 2.2; this.win(); }
    }
  }
  slide(o, dt) {
    o.x += (o.vx + o.kx) * dt; o.z += (o.vz + o.kz) * dt; o.kx = damp(o.kx, 0, 10, dt); o.kz = damp(o.kz, 0, 10, dt);
    const d = Math.hypot(o.x, o.z); if (d > this.rad) { o.x *= this.rad / d; o.z *= this.rad / d; }
  }

  strike(heavy = false) {
    const me = this.me;
    me.chain = me.chainT > 0 && !heavy ? (me.chain + 1) % 3 : 0;
    me.heavy = heavy || me.chain === 2; me.charged = heavy;
    const wind = heavy ? 0.06 : T.strikeWindupS + (me.chain === 2 ? 0.06 : 0);
    me.rec = heavy ? T.heavyRecoverS : T.strikeRecoverS * (me.chain === 2 ? 1.2 : 0.8);
    me.st = 'strike'; me.t = wind + me.rec; me.hitDone = false; me.chainT = me.t + T.comboWindowS;
    // pick the target nearest the stick
    const best = this.tgt;
    if (FEEL.magnetism && best && !best.K.ranged) {
      const d = Math.hypot(best.x - me.x, best.z - me.z);
      me.a = Math.atan2(best.x - me.x, best.z - me.z);
      if (d < T.strikeMagnetM + 1.5 && d > 1.5) { const k = Math.min(d - 1.4, 2.5) * 10; me.kx = Math.sin(me.a) * k; me.kz = Math.cos(me.a) * k; }
    }
    this.emit('swing', { n: heavy ? 3 : me.chain, heavy: me.heavy });
  }
  land() {
    const me = this.me; me.hitDone = true;
    // a swing also cuts spears out of the air
    for (const s of this.spears) if (!s.dead && Math.hypot(s.x - me.x, s.z - me.z) < 3.2) this.deflect(s);
    let dmgCut = 1; me.whiff = true;
    for (const f of this.alive) {
      const d = Math.hypot(f.x - me.x, f.z - me.z), off = Math.abs(wrap(Math.atan2(f.x - me.x, f.z - me.z) - me.a));
      if (d > T.strikeReachM + 0.4 || (off > 1.2 && d > 1)) continue;
      me.whiff = false;
      const armored = f.K.boss && (f.st === 'wind' || f.st === 'act');
      dmgCut = armored ? 0.35 : f.K.boss && f.st === 'wait' ? 0.6 : 1;
      const breaks = me.charged && !(f.K.boss && f.brokeAt > this.t - 6);
      if (breaks && f.K.boss) f.brokeAt = this.t;
      if ((f.st === 'wait' || f.st === 'block') && f.K.guard && !breaks && (this.fury <= 0 || f.K.boss) && (f.st === 'block' || f.hits >= (f.K.boss ? 2 : 3) || this.R() < f.K.guard)) {
        f.hits = 0; if (f.st !== 'block') { f.st = 'block'; f.t = 0.4; } me.kx = -Math.sin(me.a) * 5; me.kz = -Math.cos(me.a) * 5;
        this.freeze(T.hitStopLightMs); this.emit('blocked', { f }); continue;
      }
      let dmg = (me.charged ? T.heavyDamage : T.lightDamage * (me.chain === 2 ? 1.6 : 1)) * (this.fury > 0 ? T.focusMul : 1) * (this.surge > 0 ? 1.4 : 1);
      dmg *= dmgCut; if (f.st === 'stagger') dmg *= T.riposteMul; else if (f.st === 'recover') dmg *= 1.25;
      this.damage(f, dmg, me.heavy);
    }
  }
  damage(f, dmg, heavy) {
    const me = this.me;
    f.hp -= dmg; f.hits++; f.flash = 1;
    const k = (heavy ? 1.6 : 1) * T.knockbackM * 10 * (f.K.sp ? 1 : 0);
    f.kx = Math.sin(me.a) * k; f.kz = Math.cos(me.a) * k;
    this.gain(f.K.boss ? T.focusPerHit : T.focusPerHit * 0.5);
    if (f.hp <= 0) {
      f.hp = 0; f.st = 'down'; f.t = 0; this.freeze(T.hitStopKillMs); this.count('downs');
      if (f.K.boss) this.comboT = 0;
      this.emit('down', { f, n: this.streak(f.K.boss ? 1000 : f.K.sp ? 120 : 50, f.K.boss ? 'Defeated' : f.k === 'vine' ? 'Cut through' : 'Down'), last: !this.alive.length && this.wave === this.waves.length - 1 });
      return;
    }
    this.freeze(heavy ? T.hitStopHeavyMs : T.hitStopLightMs); this.add(dmg);
    this.emit('hit', { f, heavy, riposte: f.st === 'stagger' });
    // light hits interrupt mooks; bosses only flinch to heavies or when open
    if (f.K.boss && (f.st === 'stagger' || f.st === 'recover')) { if (++f.open >= 3) { f.st = 'wait'; f.t = 0.4; f.open = 0; f.hits = 2; f.kx *= 2.5; f.kz *= 2.5; } }
    else if (f.K.sp && f.st !== 'stagger') {
      if (!f.K.boss && ((heavy && f.st !== 'wind') || me.charged || (f.st === 'wait' && f.hits < 3) || (f.st === 'wind' && !f.move.red && f.hits < 2))) { f.st = 'flinch'; f.t = heavy ? 0.6 : 0.3; }
      else if (f.K.boss && me.charged && f.st === 'wait') { f.st = 'flinch'; f.t = 0.5; }
      else if (f.st === 'wait') f.t = Math.min(f.t, 0.5);
    }
    if (f.K.boss && f.phase === 1 && f.hp < f.max / 2) { f.phase = 2; this.emit('phase', { f }); }
  }
  gain(n) {
    if (this.fury > 0) return;
    this.focus = Math.min(1, this.focus + n);
    if (this.focus >= 1) { this.focus = 0; this.fury = T.focusS; this.heal(10); this.emit('fury'); }
  }

  think(f, dt) {
    const me = this.me, K = f.K;
    f.flash = Math.max(0, (f.flash || 0) - dt * 5);
    if (f.st === 'down') { f.t += dt; f.vx = f.vz = 0; this.slide(f, dt); return; }
    f.t -= dt;
    const dx = me.x - f.x, dz = me.z - f.z, d = Math.hypot(dx, dz) || 0.01, ux = dx / d, uz = dz / d;
    if (K.ranged) {
      f.a = Math.atan2(dx, dz); f.x = Math.sin(this.t * 0.5) * 5; f.z = -this.rad - 3;
      if (f.st === 'wait' && f.t <= 0) this.windup(f, 'spear');
      else if (f.st === 'wind' && f.t <= 0) { this.loose(f); f.st = 'wait'; f.t = (this.alive.length ? 2.6 : 1.3) * this.R.range(0.8, 1.3); }
      return;
    }
    let tvx = 0, tvz = 0;
    const sp = 3.6 * K.sp * (f.phase === 2 ? 1.2 : 1);
    if (f.st !== 'flinch' && f.st !== 'stagger' && !(f.st === 'wind' && f.t < f.T * 0.35) && f.st !== 'act') f.a = dampAngle(f.a, Math.atan2(dx, dz), 10, dt);
    switch (f.st) {
      case 'wait': case 'block': {
        if (f.st === 'block' && f.t <= 0) { f.st = 'wait'; f.t = 0.1; }
        const busy = this.foes.filter(o => o !== f && (o.st === 'wind' || o.st === 'act')).length;
        const may = !FEEL.tokens || busy < T.attackTokens + (this.alive.length > 2 && this.hp > 50 && this.D.dmg > 1 ? 1 : 0);
        const hold = may ? 2.1 : 4;
        if (K.sp) {
          const radial = clamp((d - hold) * 1.5, -1, 1), orbit = d < 6 ? 0.5 * f.side : 0;
          tvx = (ux * radial - uz * orbit) * sp; tvz = (uz * radial + ux * orbit) * sp;
        }
        if (f.st === 'wait' && f.t <= 0 && may && K.moves.length) {
          let opts = K.moves.filter(m => m !== 'spear' || d > 5).filter(m => m !== 'thrust' || d > 2.5 || K.moves.length < 3);
          if (f.k === 'raven' && f.phase === 1) opts = opts.filter(m => m !== 'combo');
          const m = this.R.pick(opts.length ? opts : K.moves);
          if (d < MOVES[m].reach + (MOVES[m].lunge ? 1 : 0.6)) this.windup(f, m);
        }
        break;
      }
      case 'wind':
        if (f.t <= 0) this.act(f);
        break;
      case 'act':
        if (f.move.lunge) { tvx = Math.sin(f.a) * 16; tvz = Math.cos(f.a) * 16; f.vx = tvx; f.vz = tvz; if (!f.struck && d < 1.6) { f.struck = true; this.resolve(f); } }
        if (f.t <= 0 && f.st === 'act') {
          if (f.again > 0) { f.again--; this.windup(f, 'combo', 0.55, f.again); }
          else { f.st = 'recover'; f.t = f.move.red ? 1.0 : 0.6; }
        }
        break;
      case 'recover': case 'flinch': case 'stagger':
        if (f.t <= 0) { f.st = 'wait'; f.hits = 0; f.t = K.gap * this.R.range(0.5, 1.2) * (f.phase === 2 ? 0.7 : 1) * (1 + this.ease); if (this.R() < 0.3) f.side *= -1; }
        break;
    }
    if (!(f.st === 'act' && f.move.lunge)) { f.vx = damp(f.vx, tvx, 10, dt); f.vz = damp(f.vz, tvz, 10, dt); }
    for (const o of this.foes) if (o !== f && o.st !== 'down') { const ex = f.x - o.x, ez = f.z - o.z, q = Math.hypot(ex, ez); if (q < 1.2 && q > 0.01) { f.x += ex / q * (1.2 - q) / 2; f.z += ez / q * (1.2 - q) / 2; } }
    if (d < 0.9) { const push = (0.9 - d); if (K.sp) { f.x -= ux * push; f.z -= uz * push; } else { me.x += ux * push; me.z += uz * push; } }
    this.slide(f, dt);
  }
  windup(f, m, mul = 1, again) {
    f.move = MOVES[m]; f.mv = m; f.st = 'wind'; f.struck = false; f.open = 0;
    f.t = f.T = Math.max(0.3, this.tele(T.foeTelegraphS * f.move.w * (f.phase === 2 ? 0.88 : 1)) * mul);
    f.again = again ?? f.move.again ?? 0;
    this.emit('telegraph', { f, red: !!f.move.red, move: m });
  }
  act(f) {
    f.st = 'act'; f.t = f.move.lunge ? 0.3 : 0.15;
    this.emit('foeSwing', { f, move: f.mv });
    if (f.move.shoot) return this.loose(f);
    if (!f.move.lunge) { if (!f.move.gaze && f.K.sp) { f.kx = Math.sin(f.a) * 6; f.kz = Math.cos(f.a) * 6; } this.resolve(f); }
  }
  loose(f) {
    const me = this.me, dx = me.x - f.x, dz = me.z - f.z, d = Math.hypot(dx, dz);
    const v = T.spearMps * (this.D.tele > 1 ? 0.8 : 1);
    this.spears.push({ x: f.x, z: f.z, vx: dx / d * v, vz: dz / d * v, dead: 0, from: f });
    this.emit('throw', { f });
  }
  flySpear(s, dt) {
    s.x += s.vx * dt; s.z += s.vz * dt; if (s.dead) return;
    const me = this.me, d = Math.hypot(s.x - me.x, s.z - me.z);
    if (d < 2.2 && (me.guardT < T.parryWindowMs / 1000 * 1.4 * this.D.win || (me.st === 'strike'))) return this.deflect(s);
    if (d < 0.7) {
      s.dead = 0.001;
      if (me.st === 'dodge') { this.dodged(); return; }
      if (me.st === 'guard') { this.deflects += this.need ? 0.5 : 0; this.emit('block'); this.chip(3); return; }
      this.struck(12, 'Speared', s.from);
    }
    if (Math.hypot(s.x, s.z) > this.rad + 12) s.dead = 0.5;
  }
  deflect(s) {
    s.dead = 0.001; [s.vx, s.vz] = [-s.vz * 0.4, s.vx * 0.4]; s.cut = true; this.deflects++;
    this.freeze(T.hitStopParryMs); this.gain(T.focusPerParry); this.count('parries');
    this.emit('parry', { x: s.x, z: s.z }); this.streak(100, 'Deflected');
  }
  dodged() {
    if (this.t - this.me.dodgeAt < T.perfectDodgeMs / 1000 + 0.1) { this.gain(0.2); this.add(100, 'Perfect dodge'); this.emit('perfect'); this.count('dodges'); }
  }
  chip(n) { const m = this.mercy; this.mercy = 0; if (!this.god) this.hp = Math.max(1, this.hp - n * this.D.dmg); this.mercy = m; }
  struck(n, why, f) {
    const me = this.me, keep = this.mercy; this.mercy = 0; // each telegraphed blow counts
    const ok = this.hurt(n, why, f); if (!ok) this.mercy = keep;
    if (ok) { me.st = 'hurt'; me.t = 0.3; const a = Math.atan2(me.x - f.x, me.z - f.z); me.kx = Math.sin(a) * 8; me.kz = Math.cos(a) * 8; this.freeze(T.hitStopHeavyMs); }
  }
  resolve(f) {
    const me = this.me, M = f.move, d = Math.hypot(me.x - f.x, me.z - f.z), off = Math.abs(wrap(Math.atan2(me.x - f.x, me.z - f.z) - f.a));
    const inReach = M.lunge ? d < 1.8 : d < M.reach + 0.4 && off < M.arc + 0.3;
    if (!inReach) { if (this.t - (me.dodgeAt ?? -9) < 0.6 && d < M.reach + 3) this.dodged(); return; }
    if (me.st === 'dodge' || this.t - (me.dodgeAt ?? -9) < T.dashIFramesS) return this.dodged();
    if (!M.red && me.guardT <= T.parryWindowMs / 1000 * this.D.win) {
      f.st = 'stagger'; f.t = T.staggerS * (f.K.boss ? 1 : 1.3); f.again = 0; f.kx = -Math.sin(f.a) * 5; f.kz = -Math.cos(f.a) * 5;
      me.st = 'idle'; me.guardT = 9; this.freeze(T.hitStopParryMs); this.gain(T.focusPerParry); this.count('parries');
      this.emit('parry', { f, x: (f.x + me.x) / 2, z: (f.z + me.z) / 2 }); this.streak(100, 'Parry'); return;
    }
    if (!M.red && me.st === 'guard') { this.chip(M.dmg * T.blockChip); me.kx = Math.sin(f.a) * 5; me.kz = Math.cos(f.a) * 5; this.emit('block', { f }); this.freeze(40); return; }
    if (M.gaze) this.emit('gaze');
    this.struck(M.dmg, M.gaze ? 'Snow crashed' : f.k === 'dummy' ? 'The post won' : `Cut down by ${f.K.boss ? (f.who === 'raven' ? 'Raven' : 'your opponent') : 'the ' + f.K.name.toLowerCase()}`, f);
  }
  idle(dt) { this.me.vx = this.me.vz = 0; this.slide(this.me, dt); for (const f of this.foes) { f.vx = f.vz = 0; if (f.st === 'down') f.t += dt; this.slide(f, dt); } }
  hud() {
    const meters = [{ id: 'hp', label: 'Health', v: this.hp / 100 }, { id: 'boost', label: this.fury > 0 ? 'Zanshin!' : 'Focus', v: this.fury > 0 ? this.fury / T.focusS : this.focus }];
    const boss = this.foes.find(f => f.K.boss);
    if (boss) meters.push({ id: 'foe', label: boss.K.name, v: boss.hp / boss.max });
    let info = boss ? '' : `Wave ${this.wave + 1}/${this.waves.length}`;
    if (this.need) info += ` · Deflected ${Math.min(this.need, Math.floor(this.deflects))}/${this.need}`;
    if (this.F.timer) info = `${Math.ceil(this.timer)} s before the scroll opens`;
    const w = [...this.foes, this.thrower].find(f => f && f.st === 'wind');
    return { meters, info, prompt: w ? (w.move.red ? 'b:Dodge!' : 'c:Parry') : '' };
  }
  pose() { const m = this.me; return [m.x, 0, m.z, m.a, Math.hypot(m.vx, m.vz)]; }
}
