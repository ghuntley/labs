// Fixed-step simulation of one zone: the hero, foes, allies, projectiles and hazards.
import { T, FEEL, DIFFICULTY, gravity, jumpSpeed } from './tuning.js';
import { clamp, damp, dist, angleTo, wrap, turnTo, rng } from './util.js';
import { FOES, ALLIES, FORMS, WEAPONS, ARMOR, ABILITIES, GIANT_ABILITIES, CAST, CROWDS } from './data.js';

let UID = 1;
export const resetIds = () => { UID = 1; };
export const NOINPUT = { mx: 0, mz: 0 };

export function stats(p) {
  const L = p.lvl, w = WEAPONS[p.eq[0]] || WEAPONS[0], a = ARMOR[p.eq[1]] || ARMOR[0], has = p.has, k = i => p.perks[i] || 0;
  return {
    hp: Math.round((T.baseHp + T.hpPerLevel * L) * (1 + 0.12 * k(1) + (has('amulet') ? 0.15 : 0))),
    dmg: (T.baseDamage + T.damagePerLevel * L) * w.dmg * (1 + 0.1 * k(0)),
    melee: has('gauntlets') ? 1.12 : 1,
    def: Math.min(0.7, a.def + (has('ring') ? 0.05 : 0)),
    crit: T.critChance + 0.06 * k(4) + (has('gem') ? 0.08 : 0),
    cdr: 0.88 ** k(2), leech: 0.04 * k(3), heals: T.healCharges + k(5),
    dodgeCost: T.dodgeCost * 0.7 ** k(6), regen: T.energyRegenPerS * (1 + 0.25 * k(7)),
    speed: has('boots') ? 1.12 : 1, col: w.col, weapon: w.m,
  };
}
// Foes scale with the hero so every chapter plays at a similar pace.
const foeHp = (L, giant) => (T.baseDamage + T.damagePerLevel * L) * T.foeHpHits * (1 + L / 120) * (giant ? 1 : 1 + T.foeHpPerAbility * ABILITIES.filter(a => a.lvl > 1 && a.lvl <= L).length);
const foeDmg = L => (T.baseHp + T.hpPerLevel * L) * T.enemyDamageFrac;

export class Sim {
  constructor(L, prof, o = {}) {
    this.L = L; this.prof = prof; this.diff = DIFFICULTY[o.diff] || DIFFICULTY.normal; this.R = rng(o.seed || 1234);
    this.t = 0; this.ents = []; this.shots = []; this.hazards = []; this.pickups = []; this.events = []; this.timers = []; this.camps = [];
    this.stop = 0; this.slow = 0; this.god = !!o.god; this.frozen = false; this.k = L.giant || 1; this.assist = 1;
    this.st = stats(prof);
    const s = o.at || L.spawn;
    this.p = { id: 0, x: s.x, y: s.y ?? L.ground(s.x, s.z), z: s.z, a: s.a || 0, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, hp: this.st.hp, en: T.energyMax, r: T.bodyRadiusM,
      ground: true, coyote: 0, jbuf: 0, abuf: null, abufT: 0, st: 'move', stT: 0, combo: 0, comboT: 0, cd: {}, dodgeCd: 0, inv: 0, hurtT: 9, heals: this.st.heals, healT: 0,
      fuel: T.jetFuelS, safe: { x: s.x, y: s.y || 0, z: s.z }, form: null, mount: false, target: null, combat: 0, dead: 0, shotCd: 0, fly: false };
    this.canFight = !L.real;
    if (L.giant) this.setForm(L.id === 'chthonia' ? 'mech' : 'mech_s');
  }
  emit(k, o = {}) { this.events.push({ k, ...o }); }
  after(t, fn) { this.timers.push({ t, fn }); }
  refresh() { const f = this.p.hp / this.st.hp; this.st = stats(this.prof); this.p.hp = Math.max(1, Math.round(this.st.hp * f)); }
  get abilities() { return this.p.form ? GIANT_ABILITIES : ABILITIES; }
  unlocked(ab) { return this.prof.lvl >= ab.lvl; }
  setForm(f) {
    const p = this.p; p.form = f && FORMS[f] ? f : null; p.r = p.form ? FORMS[f].r : T.bodyRadiusM; p.cd = {};
    this.k = p.form ? (this.L.giant || 8) : 1; this.emit('form', { f: p.form });
  }
  place(s) { const p = this.p; Object.assign(p, { x: s.x, y: s.y ?? this.L.ground(s.x, s.z), z: s.z, a: s.a ?? p.a, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0 }); p.safe = { x: p.x, y: p.y, z: p.z }; }

  // ------------------------------------------------------------ spawning
  freeSpot(x, z, r, y) {
    const L = this.L;
    for (let i = 0; i < 24; i++) {
      const a = this.R() * 6.283, d = r * Math.sqrt(this.R()) * (i > 16 ? 0.3 : 1), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      const g = L.ground(px, pz, (y ?? 1e4) + 1);
      if (g < -1e3 || (L.indoor && L.rooms.length && !L.roomAt(px, pz)) || L.blocked(px, pz, g, 0.5)) continue;
      if (!L.indoor && !L.void && Math.hypot(px, pz) > L.r - 2) continue;
      return { x: px, y: g, z: pz };
    }
    return { x, y: y ?? Math.max(0, L.ground(x, z)), z };
  }
  spawn(type, x, z, o = {}) {
    const d = FOES[type]; if (!d) throw new Error('no foe ' + type);
    const L = this.prof.lvl, s = o.exact ? { x, z, y: o.y ?? this.L.ground(x, z) } : this.freeSpot(x, z, o.spread ?? 6 * this.k, o.y);
    const hp = Math.round(foeHp(L, d.giant) * d.hp * (o.hpK || 1));
    const e = { id: UID++, type, d, team: 1, name: o.name || d.name, ...s, hx: s.x, hz: s.z, a: angleTo(s, this.p), hp, max: hp, dmg: foeDmg(L) * d.dmg * (d.ai === 'boss' ? 1.3 : 1), r: d.r, st: 'idle', stT: 0, cd: T.firstAttackDelayS + this.R(), kx: 0, kz: 0, speed: 0, boss: d.ai === 'boss', tag: o.tag, mv: 0, ...o.props };
    if (o.aggro) { e.st = 'chase'; e.hunt = true; }
    this.ents.push(e); this.emit('spawn', { e }); return e;
  }
  ally(type, o = {}) {
    const d = ALLIES[type], L = this.prof.lvl, s = this.freeSpot(this.p.x, this.p.z, 4 * this.k, this.p.y), hp = foeHp(L) * 8;
    const e = { id: UID++, type, d: { ...d, speed: d.r ? 24 : 8, look: d.look }, team: 0, ally: true, name: d.name || CAST[type]?.name || 'Gunter', ...s, a: this.p.a, hp, max: hp, dmg: this.st.dmg * 0.45, r: d.r || 0.5, st: 'chase', stT: 0, cd: 1, kx: 0, kz: 0, speed: 0, slot: this.ents.filter(e => e.ally).length, ...o };
    this.ents.push(e); this.emit('spawn', { e }); return e;
  }
  npc(n, i = 0) {
    const look = n.look || CAST[n.who]?.look || (CROWDS[n.who] ? CROWDS[n.who][i % CROWDS[n.who].length] : CROWDS.civ[0]);
    const g = n.gy ?? this.L.ground(n.x, n.z, this.L.indoor || this.L.void ? (n.st === 'sit' ? 0 : 50) : this.L.height(n.x, n.z) + 0.6);
    const e = { id: UID++, npc: true, team: 2, who: n.who, name: n.name || (CAST[n.who] && n.who !== 'sixer' ? CAST[n.who].name : ''), d: { look: n.hold ? { ...look, hold: n.hold } : look }, x: n.x, z: n.z, y: (g < -1e3 ? 0 : g) + (n.y || 0), hx: n.x, hz: n.z, a: n.a || 0, ha: n.a || 0, r: 0.4, st: n.st || 'idle', stT: 0, speed: 0, pose: n.pose, n, wait: this.R() * 4 };
    if (this.L.giant && !look.model) e.scale = this.L.giant * 1.6;
    this.ents.push(e); return e;
  }
  populate(ch, crowd = 1) {
    this.L.npcs.forEach((n, i) => { if (n.until && ch >= n.until) return; if (n.crowd !== undefined && n.crowd >= T.npcCount * crowd * 1.6) return; if (n.crowd !== undefined && (i * 0.618) % 1 > crowd) return; this.npc(n, i); });
    for (const m of this.L.mobs) if (!m.need || ch >= m.need) this.camps.push({ ...m, live: [], t: 0 });
  }
  remove(e) { e.gone = true; }
  clear(f) { for (const e of this.ents) if (f(e)) e.gone = true; this.ents = this.ents.filter(e => !e.gone); }
  foes() { return this.ents.filter(e => e.team === 1 && !e.dead && !e.gone); }

  // ------------------------------------------------------------ step
  step(dt, inp = NOINPUT) {
    if (this.stop > 0) { this.stop -= dt; this.buffer(inp); return; }
    if (this.slow > 0) { this.slow -= dt; dt *= T.perfectSlowMul; }
    this.t += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) if ((this.timers[i].t -= dt) <= 0) { const f = this.timers[i].fn; this.timers.splice(i, 1); f(); }
    this.hero(dt, this.frozen ? NOINPUT : inp);
    if (!this.frozen) {
      this.tokens();
      for (const e of this.ents) if (!e.gone) e.npc ? this.idle(e, dt) : this.think(e, dt);
      this.separate(); this.fly(dt); this.burn(dt); this.loot(dt); this.respawns(dt);
    } else for (const e of this.ents) { e.speed = 0; if (e.npc && e.story && !e.n.st && !e.mate && e.pose !== 'dance') e.a = turnTo(e.a, angleTo(e, this.p), 6, dt); if (e.dead && (e.stT += dt) > T.corpseS) e.gone = true; }
    if (this.ents.some(e => e.gone)) this.ents = this.ents.filter(e => !e.gone);
  }
  buffer(inp) { const b = inp.press; if (inp.tap) { this.p.tap = inp.tap; this.p.tapT = FEEL.buffer ? T.inputBufferS : 0.001; } if (b) { this.p.abuf = b; this.p.abufT = FEEL.buffer ? T.inputBufferS : 0.001; } if (inp.jump) this.p.jbuf = FEEL.buffer ? T.jumpBufferS : 0.001; }

  respawns(dt) {
    for (const c of this.camps) {
      const d = dist(c, this.p);
      if (!c.on && !c.mute && d < 110 * this.k && (c.t -= dt) <= 0) { c.on = true; c.live = Array.from({ length: c.n }, () => this.spawn(c.type, c.x, c.z, { spread: c.r, props: { camp: c } })); }
      else if (c.on) {
        if (c.live.every(e => e.dead || e.gone)) { c.on = false; c.t = T.enemyRespawnS; }
        else if (d > 170 * this.k) { for (const e of c.live) e.gone = true; c.on = false; c.t = 0; }
      }
    }
  }

  // ------------------------------------------------------------ hero
  hero(dt, inp) {
    const p = this.p, L = this.L, k = this.k, S = this.st;
    p.stT += dt; p.inv -= dt; p.dodgeCd -= dt; p.shotCd -= dt; p.comboT -= dt; p.hurtT += dt; p.combat -= dt; p.jbuf -= dt; p.abufT -= dt; p.tapT = (p.tapT || 0) - dt;
    for (const c in p.cd) p.cd[c] -= dt;
    if (p.dead > 0) { p.dead -= dt; if (p.dead <= 0) this.revive(); return; }
    this.buffer(inp);
    p.en = Math.min(T.energyMax, p.en + S.regen * dt);
    if (p.hurtT > T.hpRegenDelayS) p.hp = Math.min(S.hp, p.hp + S.hp * T.hpRegenFracPerS * dt);
    if (p.heals < S.heals && (p.healT += dt) > T.healRechargeS) { p.heals++; p.healT = 0; }

    let mx = inp.mx || 0, mz = inp.mz || 0; const mag = Math.min(1, Math.hypot(mx, mz));
    if (mag > 0.01) { const l = Math.hypot(mx, mz); mx /= l; mz /= l; }

    // actions
    const busy = (p.st === 'strike' || p.st === 'heavy' || p.st === 'cast' || p.st === 'nova' || p.st === 'channel') && p.stT < p.lock || p.st === 'dodge' && p.stT < T.dodgeTimeS || p.st === 'dash';
    if (p.abuf && p.abufT > 0 && (!busy || (p.abuf === 'dodge' && p.st !== 'dodge' && p.st !== 'dash'))) { const b = p.abuf; p.abuf = null; this.act(b, inp, mx, mz, mag); }
    else if (!busy) {
      const tap = p.tapT > 0 ? p.tap : null;
      if (inp.fire || tap === 'attack') { p.tapT = 0; this.act('attack', inp, mx, mz, mag); }
      else if (inp.shoot || tap === 'shoot') { if (p.shotCd <= 0) p.tapT = 0; this.act('shoot', inp, mx, mz, mag); }
    }
    if (p.st !== 'move' && p.st !== 'dodge' && p.st !== 'dash' && p.stT > (p.dur || 0.4)) this.set('move');
    if (p.st === 'dodge' && p.stT >= T.dodgeTimeS) this.set('move');

    // locomotion
    if (p.mount && (p.combat > 0 || L.indoor || L.void)) p.mount = false;
    let sp = (p.form ? T.giantSpeedMps * (k / 8) : p.mount ? T.mountSpeedMps : L.indoor ? T.indoorSpeedMps : inp.sprint ? T.sprintSpeedMps : T.runSpeedMps) * S.speed * mag;
    if (p.st !== 'move' && p.st !== 'shoot') sp *= p.stT < p.lock ? 0.1 : 0.6;
    if (p.st === 'shoot') sp *= 0.7;
    const tvx = mx * sp, tvz = mz * sp;
    if (p.st === 'dodge' || p.st === 'dash') { const v = (p.st === 'dash' ? 34 : T.dodgeSpeedMps) * (p.form ? k * 0.45 : 1) * (p.st === 'dodge' ? 1.25 - p.stT / T.dodgeTimeS * 0.6 : 1); p.vx = Math.sin(p.a) * v; p.vz = Math.cos(p.a) * v; if (p.st === 'dash') this.dashStep(); }
    else {
      const rate = (mag > 0.01 ? 1 / T.accelTimeS : 1 / T.stopTimeS) * (p.ground ? 1 : T.airControl) * Math.max(sp, 6 * k);
      const dx = tvx - p.vx, dz = tvz - p.vz, dl = Math.hypot(dx, dz), m = rate * dt;
      if (dl <= m) { p.vx = tvx; p.vz = tvz; } else { p.vx += dx / dl * m; p.vz += dz / dl * m; }
      if (mag > 0.1 && (p.st === 'move' || p.stT > p.lock)) p.a = turnTo(p.a, Math.atan2(mx, mz), p.form ? 6 : T.turnRatePerS, dt);
    }
    p.speed = Math.hypot(p.vx, p.vz);

    // vertical
    const jm = L.jump || 1, g = gravity() * (p.form ? 3 : 1);
    p.coyote = p.ground ? (FEEL.coyote ? T.coyoteTimeS : 0.001) : p.coyote - dt;
    const canFly = p.fly || L.zeroG || (!L.real && !L.indoor && this.prof.has('jet')) || !!p.form;
    if (p.jbuf > 0 && p.coyote > 0 && p.st !== 'dodge') {
      p.vy = jumpSpeed() * Math.sqrt(jm) * (p.form ? 4 : 1); p.ground = false; p.coyote = 0; p.jbuf = 0; p.cut = false; this.emit('jump');
      if (p.st !== 'move') this.set('move');
    }
    if (!inp.jumpHeld && p.vy > 0 && !p.cut && !p.ground && !p.flying) { p.vy *= T.jumpCutMul; p.cut = true; }
    p.flying = false;
    if (!p.ground) {
      if (canFly && inp.jumpHeld && p.vy < 2 * k && (p.fuel > 0 || p.fly || L.zeroG)) { p.flying = true; p.vy = damp(p.vy, T.jetSpeedMps * (p.form ? 3 : 1), 6, dt); if (!p.fly && !L.zeroG) p.fuel -= dt; if (L.zeroG && p.y > 22) p.vy = Math.min(p.vy, 0); if (p.y > p.safe.y + 60 * k) p.vy = Math.min(p.vy, 0); }
      else { const hang = Math.abs(p.vy) < jumpSpeed() * T.apexHangFrac ? T.apexGravityMul : 1; p.vy = Math.max(-T.maxFallMps * k, p.vy - g * (p.vy < 0 ? T.fallGravityMul : 1) * hang * (L.zeroG ? 0.25 : 1) * dt); }
    } else p.fuel = Math.min(T.jetFuelS, p.fuel + T.jetRefillPerS * dt);

    p.kx = damp(p.kx, 0, T.knockbackDecayPerS, dt); p.kz = damp(p.kz, 0, T.knockbackDecayPerS, dt);
    const ox = p.x, oz = p.z, steps = Math.ceil(Math.hypot(p.vx, p.vz) * dt / 0.3) || 1, n = Math.min(steps, 6);
    for (let i = 0; i < n; i++) { p.x += (p.vx + p.kx) * dt / n; p.z += (p.vz + p.kz) * dt / n; L.push(p, p.form ? p.r * 0.6 : p.r, 1.7 * k, T.stepUpM * k); }
    if (L.void && p.ground && (p.st !== 'move' || (Math.abs(p.kx) + Math.abs(p.kz) > 0.5 && mag < 0.1))) { if (L.ground(p.x, p.z, p.y) < -1e3) { p.x = ox; p.z = oz; } }
    p.y += p.vy * dt;
    if (L.indoor && !L.zeroG) { const rm = L.roomAt(p.x, p.z); if (rm && p.y > rm.y + rm.h - 2) { p.y = Math.max(rm.y, rm.y + rm.h - 2); p.vy = Math.min(0, p.vy); } }
    const gy = L.ground(p.x, p.z, p.y, T.stepUpM * k);
    if (p.y <= gy || (p.ground && p.vy <= 0 && p.y - gy < 0.6 * k)) {
      if (!p.ground && p.vy < -6) this.emit('land', { v: -p.vy });
      p.y = gy; p.vy = 0; p.ground = true;
      if (!L.void || L.cols.some(c => c.r > 5 && Math.hypot(c.x - p.x, c.z - p.z) < c.r - 2)) { p.safe.x = p.x; p.safe.y = p.y; p.safe.z = p.z; }
    } else if (p.y > gy + 0.05) p.ground = false;
    if (L.void && p.y < p.safe.y - 25) { this.place({ ...p.safe, a: p.a }); p.ground = true; this.emit('respawn'); if (!this.god) this.hurt(S.hp * 0.1, null, true); }
    for (const f of L.fx) if (f.k === 'trap' && Math.abs(p.x - f.x) < f.r && Math.abs(p.z - f.z) < f.r && p.inv <= 0) { this.hurt(S.hp * 0.12, null, true); this.emit('trap'); }
    if (p.target && (p.target.dead || p.target.gone || dist(p.target, p) > 60 * k)) p.target = null;
  }
  set(st, lock = 0, dur = 0.4) { const p = this.p; p.st = st; p.stT = 0; p.lock = lock; p.dur = dur; p.seq = (p.seq || 0) + 1; }

  /** Best foe near the aim direction. */
  pick(range, cone, dir) {
    const p = this.p; let best = null, bs = 1e9;
    if (p.target && !p.target.dead && dist(p.target, p) - p.target.r < range) return p.target;
    for (const e of this.ents) {
      if (e.team !== 1 || e.dead || e.passive) continue;
      const d = dist(e, p) - e.r; if (d > range || Math.abs(e.y - p.y) > 8 * this.k) continue;
      const off = Math.abs(wrap(angleTo(p, e) - dir)); if (off > cone && d > 1.5 * this.k) continue;
      const s = d / range + off; if (s < bs) { bs = s; best = e; }
    }
    return best;
  }
  act(b, inp, mx, mz, mag) {
    const p = this.p, k = this.k, S = this.st, aim = mag > 0.1 ? Math.atan2(mx, mz) : inp.aim ?? p.a;
    if (b === 'dodge') {
      if (p.dodgeCd > 0 || !p.ground) return;
      if (p.en < S.dodgeCost) return this.emit('deny', { why: 'Not enough energy' });
      p.en -= S.dodgeCost; p.from = { x: p.x, z: p.z }; p.a = mag > 0.1 ? aim : p.a; p.dodgeCd = T.dodgeCooldownS; p.inv = Math.max(p.inv, T.dodgeInvulnS); p.mount = false; this.set('dodge', T.dodgeTimeS, T.dodgeTimeS); this.emit('dodge'); return;
    }
    if (b === 'heal') {
      if (p.heals < 1) return this.emit('deny', { why: 'No healing charges left' });
      if (p.hp >= S.hp) return this.emit('deny', { why: 'Already at full health' });
      p.heals--; this.heal(S.hp * T.healFrac); this.emit('heal', { x: p.x, y: p.y, z: p.z }); return;
    }
    if (b === 'mount') {
      if (!this.prof.has('mount') || this.L.indoor || this.L.void || this.L.real || p.form) return this.emit('deny', { why: this.prof.has('mount') ? 'You cannot ride here' : 'No mount yet' });
      if (p.combat > 0) return this.emit('deny', { why: 'Cannot ride in combat' });
      p.mount = !p.mount; this.emit('mount', { on: p.mount }); return;
    }
    if (!this.canFight) return;
    if (b === 'attack') {
      const e = FEEL.magnet ? this.pick(T.magnetRangeM * k, T.magnetConeRad, aim) || this.pick(3 * k, 4, aim) : null;
      p.combo = p.comboT > 0 ? (p.combo + 1) % 3 : 0; p.comboT = T.comboWindowS; p.mount = false;
      const fin = p.combo === 2, wind = T.strikeWindupS * (fin ? 1.6 : 1) * (p.form ? 2 : 1);
      p.a = e ? angleTo(p, e) : aim; p.act = p.combo;
      this.set(fin ? 'heavy' : 'strike', T.strikeCancelS * (fin ? 1.5 : 1) * (p.form ? 1.8 : 1), 0.42 * (p.form ? 1.8 : 1));
      if (e) { const gap = dist(e, p) - e.r - 1.2 * k; if (gap > 0) { const v = Math.min(T.lungeSpeedMps * k, gap * 9); p.kx = Math.sin(p.a) * v; p.kz = Math.cos(p.a) * v; } }
      this.emit('swing', { fin, col: S.col });
      const seq = p.seq;
      this.after(wind, () => { if (p.seq === seq || p.st === 'strike' || p.st === 'heavy') this.cleave(T.strikeReachM * k * (fin ? 1.25 : 1), fin ? 3.2 : T.strikeArcRad, S.dmg * S.melee * (fin ? T.finisherMul : 1), fin); });
      return;
    }
    if (b === 'shoot') {
      if (p.shotCd > 0) return;
      if (p.en < T.boltCost) { p.shotCd = 0.4; return this.emit('deny', { why: 'Not enough energy' }); }
      const dir = inp.aim ?? aim, e = FEEL.aimAssist ? this.pick(T.boltRangeM * k, T.aimAssistConeRad, dir) || this.pick(T.boltRangeM * k, 1.2, dir) || this.pick(20 * k, 4, dir) : null;
      p.en -= T.boltCost; p.shotCd = T.boltIntervalS; p.a = e ? angleTo(p, e) : dir; p.mount = false;
      this.set('shoot', 0.12, 0.35);
      this.shoot(p, 0, e, S.dmg * T.boltDamageMul, p.form ? 'gold' : 'cyan', T.boltSpeedMps * (p.form ? 4 : 1));
      return;
    }
    const i = +b.slice(1), ab = this.abilities[i];
    if (!ab || b[0] !== 'a') return;
    if (!this.unlocked(ab)) return this.emit('deny', { why: `${ab.name} unlocks at level ${ab.lvl}` });
    if (p.cd[ab.id] > 0) return this.emit('deny', { why: `${ab.name} is recharging`, quiet: 1 });
    if (p.en < ab.cost) return this.emit('deny', { why: 'Not enough energy' });
    p.en -= ab.cost; p.cd[ab.id] = ab.cd * S.cdr; p.mount = false;
    this.cast(ab, i, inp.aim ?? aim, mag > 0.1 ? aim : null);
  }
  cast(ab, i, aim, move) {
    const p = this.p, k = this.k, dmg = this.st.dmg * ab.dmg, R = ab.r * k;
    const e = this.pick(T.boltRangeM * k, 0.9, aim) || this.pick(25 * k, 4, aim);
    if (e && ab.kind !== 'nova') p.a = angleTo(p, e); else if (move != null) p.a = move; else if (ab.kind !== 'nova') p.a = aim;
    this.set(ab.anim, 0.25, ab.kind === 'beam' ? 0.9 : 0.55);
    const tx = e ? e.x : p.x + Math.sin(p.a) * 14 * k, tz = e ? e.z : p.z + Math.cos(p.a) * 14 * k, ty = e ? e.y : Math.max(p.y - 2, this.L.ground(tx, tz, p.y + 2));
    this.emit('cast', { ab, i, x: p.x, y: p.y, z: p.z, a: p.a, tx, ty, tz, r: R });
    switch (ab.kind) {
      case 'nova': this.after(0.1, () => { this.blast(p.x, p.z, R, dmg, { heavy: 1, col: ab.col }); }); break;
      case 'blast': this.shoot(p, 0, e, dmg, ab.col, 34 * (p.form ? 4 : 1), { splash: R, big: 1 }); break;
      case 'dash': this.set('dash', 0.3, 0.3); p.inv = Math.max(p.inv, 0.4); p.dashHit = new Set(); p.dashAb = ab; break;
      case 'chain': {
        const hit = []; let cur = e, from = p;
        this.after(0.08, () => {
          while (cur && hit.length < 6) { hit.push(cur); this.emit('chain', { a: { x: from.x, y: from.y + 1.3 * k, z: from.z }, b: { x: cur.x, y: cur.y + 1.2 * k, z: cur.z }, col: ab.col }); this.damage(cur, dmg * (1 - hit.length * 0.08), { col: ab.col }); from = cur; cur = this.foes().filter(f => !hit.includes(f) && !f.passive && dist(f, from) < R).sort((a, b) => dist(a, from) - dist(b, from))[0]; }
          if (!hit.length) this.emit('chain', { a: { x: p.x, y: p.y + 1.3, z: p.z }, b: { x: tx, y: ty + 1, z: tz }, col: ab.col });
        });
        break;
      }
      case 'rain': for (let n = 0; n < 9; n++) this.after(0.25 + n * 0.16, () => { const a = this.R() * 6.28, d = n ? this.R() * R : 0, x = tx + Math.cos(a) * d, z = tz + Math.sin(a) * d; this.emit('meteor', { x, y: ty, z, r: R * 0.45, col: ab.col }); this.after(0.35, () => { this.blast(x, z, R * 0.45, dmg, { col: ab.col, rain: 1 }); this.emit('boom', { x, y: ty, z, r: R * 0.4, col: ab.col }); }); }); break;
      case 'beam': { const a = p.a; this.emit('beam', { x: p.x, y: p.y + 2 * k, z: p.z, a, len: 22 * k, w: R, col: ab.col, team: 0 }); for (let n = 0; n < 5; n++) this.after(0.15 + n * 0.14, () => { for (const f of this.foes()) if (inLine(f, p.x, p.z, a, 22 * k, R)) this.damage(f, dmg / 5, { col: ab.col }); }); break; }
    }
  }
  dashStep() {
    const p = this.p, ab = p.dashAb;
    for (const f of this.foes()) if (!p.dashHit.has(f) && dist(f, p) < ab.r * this.k + f.r) { p.dashHit.add(f); this.damage(f, this.st.dmg * ab.dmg, { heavy: 1, stun: 1.5, col: ab.col }); }
    if (p.stT > 0.3) { this.set('move'); this.emit('boom', { x: p.x, y: p.y, z: p.z, r: ab.r * this.k, col: ab.col, soft: 1 }); }
  }
  cleave(reach, arc, dmg, heavy) {
    const p = this.p; let n = 0;
    for (const f of this.foes()) {
      if (f.passive || dist(f, p) - f.r > reach || Math.abs(f.y - p.y) > 4 * this.k) continue;
      if (Math.abs(wrap(angleTo(p, f) - p.a)) > arc / 2 && dist(f, p) > f.r + 0.8) continue;
      this.damage(f, dmg, { heavy, col: this.st.col, melee: 1 }); n++;
    }
    if (n && FEEL.hitStop) this.stop = heavy ? T.hitStopHeavyS : T.hitStopLightS;
  }
  blast(x, z, r, dmg, o) { for (const f of this.foes()) if (!f.passive && Math.hypot(f.x - x, f.z - z) - f.r < r) this.damage(f, dmg, o); }
  heal(n) { const p = this.p, v = Math.min(n, this.st.hp - p.hp); p.hp += v; if (v >= 1) this.emit('healed', { v }); }

  damage(e, n, o = {}) {
    if (e.dead || e.passive || e.gone) return;
    const p = this.p; let crit = false;
    if (!o.ally) { n *= this.diff.dealt * (0.92 + this.R() * 0.16); if (this.R() < this.st.crit) { crit = true; n *= T.critMul; } p.combat = 5; if (this.st.leech) p.hp = Math.min(this.st.hp, p.hp + n * this.st.leech); }
    if (o.rain && e.boss) n *= T.rainOnBossMul;
    if (e.raid) { this.emit('raidhit', { e, frac: n / e.max, ally: !!o.ally }); }
    else e.hp -= n;
    if (e.floor && e.hp < e.max * e.floor) e.hp = e.max * e.floor;
    this.emit('hit', { e, n, crit, heavy: !!o.heavy, col: o.col || 'white', ally: !!o.ally, x: e.x, y: e.y, z: e.z });
    if (e.st === 'idle' || e.st === 'return') { e.st = 'chase'; e.stT = 0; if (e.camp) for (const c of e.camp.live) if (c.st === 'idle') { c.st = 'chase'; c.cd = Math.max(c.cd, 0.6); } }
    if (!e.boss) {
      const a = angleTo(o.from || p, e), kb = T.knockbackMps * (o.heavy ? 1.5 : 0.6) * (e.d.ai === 'brute' ? 0.3 : 1) * (e.d.giant ? 3 : 1);
      e.kx = Math.sin(a) * kb; e.kz = Math.cos(a) * kb;
      if (o.stun) { e.st = 'stun'; e.stT = -o.stun; e.tok = false; }
      else if ((o.heavy || (e.d.ai === 'swarm' && !o.ally)) && e.st !== 'stun' && !(e.poise > this.t)) { e.st = 'stun'; e.stT = -T.staggerS; e.tok = false; e.poise = this.t + T.staggerGapS; }
    }
    if (e.floor && e.hp <= e.max * e.floor + 0.01) { e.passive = true; e.done = true; e.st = 'idle'; for (const h of this.hazards) if (h.src === e) h.dead = true; this.emit('yield', { e }); return; }
    if (e.hp <= 0) this.kill(e);
  }
  kill(e) {
    e.hp = 0; e.dead = true; e.st = 'dead'; e.stT = 0; e.tok = false;
    for (const h of this.hazards) if (h.src === e) h.dead = true;
    if (e.team === 1) {
      if (this.p.target === e) this.p.target = null;
      this.emit('kill', { e });
      if (e.boss) { if (FEEL.slowMo) this.slow = T.killSlowS * 2; for (const f of this.foes()) if (f.add === e) this.kill(f); }
      else if (FEEL.hitStop && !this.foes().some(f => f.st !== 'idle')) this.stop = T.hitStopKillS;
      if (!e.raid && !e.add) { const v = Math.round((8 + this.prof.lvl * 6) * e.d.hp * (this.prof.has('bag') ? 1.25 : 1)); for (let i = 0; i < (e.boss ? 8 : 2); i++) this.pickups.push({ id: UID++, x: e.x, y: e.y + 1, z: e.z, vx: this.R.range(-4, 4), vy: 6, vz: this.R.range(-4, 4), v: Math.ceil(v / (e.boss ? 8 : 2)), t: 0, kind: 'coin' }); if (this.R() < 0.12) this.pickups.push({ id: UID++, x: e.x, y: e.y + 1, z: e.z, vx: 0, vy: 6, vz: 0, t: 0, kind: 'heal' }); }
    }
  }
  hurt(n, src, pure) {
    const p = this.p; if (p.dead > 0 || this.frozen) return false;
    if (!pure) {
      if (p.inv > 0) { this.perfect(); return false; }
      n *= this.diff.taken * this.assist * (1 - this.st.def); if (FEEL.lastStand && p.hp < this.st.hp * T.lastStandFrac) n *= T.lastStandMul;
    }
    if (this.god) n = Math.min(n, Math.max(0, p.hp - this.st.hp * 0.3));
    p.hp -= n; p.hurtT = 0; p.inv = T.mercyInvulnS * (pure ? 1 : 0.4); p.combat = 5; p.mount = false;
    if (src) { const a = angleTo(src, p); p.kx = Math.sin(a) * 6; p.kz = Math.cos(a) * 6; }
    this.emit('hurt', { n, src });
    if (p.hp <= 0) { p.hp = 0; p.dead = T.respawnS; this.set('dead', 99, 99); this.emit('died', { src }); for (const e of this.ents) if (e.team === 1 && !e.dead && !e.hunt) { e.st = 'return'; } this.hazards = []; this.shots = []; }
    return true;
  }
  /** An attack that lands just after a dodge began. */
  perfect() {
    const p = this.p;
    if (p.st !== 'dodge' || p.stT >= T.perfectDodgeWindowS || p.perfect) return;
    p.perfect = 1; if (FEEL.slowMo) this.slow = T.perfectSlowS * 0.5; p.en = Math.min(T.energyMax, p.en + 25); this.emit('perfect'); this.after(1, () => { p.perfect = 0; });
  }
  revive() {
    const p = this.p; p.dead = 0; p.hp = this.st.hp; p.en = T.energyMax; p.heals = this.st.heals; p.inv = 2; p.combat = 0; this.set('move');
    this.place(this.checkpoint || this.L.spawn); this.emit('respawn');
  }

  // ------------------------------------------------------------ projectiles & hazards
  shoot(src, team, tgt, dmg, col, speed, o = {}) {
    const k = this.k, big = src.form || src.d?.giant || (src.ally && src.r > 2);
    const y = src.y + (big ? 2.2 * k : src.r > 2 ? src.r : 1.3 + (src.d?.look?.hover || 0)), a = tgt ? angleTo(src, tgt) + (o.off || 0) : src.a + (o.off || 0);
    const ty = tgt ? tgt.y + (big ? 1.6 * k : 1.1 + (tgt.d?.look?.hover || 0)) : y, d = tgt ? Math.max(1, dist(src, tgt)) : 30;
    this.shots.push({ id: UID++, x: src.x + Math.sin(a) * (src.r || 0.5) * 0.8, y, z: src.z + Math.cos(a) * (src.r || 0.5) * 0.8, vx: Math.sin(a) * speed, vz: Math.cos(a) * speed, vy: clamp((ty - y) / d, -0.6, 0.6) * speed, team, tgt: team === 0 ? tgt : null, dmg, col, life: team ? 3.5 : 1.4, src, speed, r: (o.big ? 1 : T.boltRadiusM) * (big ? k * 0.6 : 1), ...o });
    this.emit('shoot', { team, col, x: src.x, y, z: src.z, big: !!o.big });
  }
  fly(dt) {
    const p = this.p;
    for (const s of this.shots) {
      s.life -= dt;
      if (s.tgt && !s.tgt.dead) { const big = s.r > 1.5, dx = s.tgt.x - s.x, dy = s.tgt.y + (big ? 1.6 * this.k : 1.1 + (s.tgt.d.look.hover || 0) * (s.tgt.r > 2 ? 0.3 : 1)) - s.y, dz = s.tgt.z - s.z, l = Math.hypot(dx, dy, dz) || 1; s.vx = damp(s.vx, dx / l * s.speed, 14, dt); s.vy = damp(s.vy, dy / l * s.speed, 14, dt); s.vz = damp(s.vz, dz / l * s.speed, 14, dt); }
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      let hit = null;
      if (s.team === 0) { for (const e of this.ents) if (e.team === 1 && !e.dead && !e.passive && Math.hypot(e.x - s.x, e.z - s.z) < e.r + s.r && s.y > e.y - 1 && s.y < e.y + Math.max(3.5, e.r * 3) + (e.d.look.hover || 0)) { hit = e; break; } }
      else if (Math.hypot(p.x - s.x, p.z - s.z) < p.r * T.hurtboxMul + s.r && s.y > p.y - 0.5 && s.y < p.y + 2.2 * this.k * (p.form ? 1.6 : 1)) hit = p;
      const wall = !hit && s.life < (s.team ? 3.45 : 1.38) && ((!this.L.void && s.y < this.L.ground(s.x, s.z, s.y, 0) - 0.05) || this.L.near(s.x, s.z).some(c => !c.off && !c.thin && s.y > c.y0 && s.y < c.y1 && this.L.inside(c, s.x, s.z)));
      if (hit || wall || s.life <= 0) {
        s.dead = true;
        if (s.splash) { this.blast(s.x, s.z, s.splash, s.dmg, { heavy: 1, col: s.col }); this.emit('boom', { x: s.x, y: s.y - 1, z: s.z, r: s.splash, col: s.col }); }
        else if (hit) { if (hit === p) this.hurt(s.dmg, s.src); else this.damage(hit, s.dmg, { col: s.col, ally: s.ally, from: s.src }); this.emit('impact', { x: s.x, y: s.y, z: s.z, col: s.col }); }
        else if (wall) this.emit('impact', { x: s.x, y: s.y, z: s.z, col: s.col });
      }
    }
    this.shots = this.shots.filter(s => !s.dead);
  }
  hazard(src, o) { const h = { id: UID++, src, t: 0, dur: T.telegraphS, shape: 'circle', y: src.y, dmg: src.dmg * 1.5, col: src.d.col || 'rage', ...o }; this.hazards.push(h); this.emit('warn', { h }); return h; }
  burn(dt) {
    const p = this.p;
    for (const h of this.hazards) {
      if (h.dead) continue; h.t += dt; if (h.t < h.dur) continue; h.dead = true;
      const pad = -p.r * 0.3;
      const inside = o => {
        const d = Math.hypot(o.x - h.x, o.z - h.z);
        if (h.shape === 'circle') return d < h.r + pad;
        if (h.shape === 'ring') return d < h.r && d > h.inner;
        if (h.shape === 'cone') return d < h.r && Math.abs(wrap(Math.atan2(o.x - h.x, o.z - h.z) - h.a)) < h.arc / 2;
        return inLine({ x: o.x, z: o.z, r: p.r }, h.x, h.z, h.a, h.r, h.w / 2);
      };
      if (Math.abs(p.y - h.y) < 6 * this.k) { if (inside(p)) this.hurt(h.dmg, h.src); else if (p.st === 'dodge' && p.from && inside(p.from)) this.perfect(); }
      this.emit('blast', { h });
    }
    this.hazards = this.hazards.filter(h => !h.dead);
  }
  loot(dt) {
    const p = this.p;
    for (const c of this.pickups) {
      c.t += dt;
      if (c.t > 0.5) { const dx = p.x - c.x, dy = p.y + 1 - c.y, dz = p.z - c.z, l = Math.hypot(dx, dy, dz) || 1, v = Math.min(l, (10 + c.t * 30) * this.k * dt * (l < T.magnetPickupM * 6 * this.k || c.t > 2 ? 1 : 0)); c.x += dx / l * v; c.y += dy / l * v; c.z += dz / l * v; if (l < 0.8 * this.k) { c.dead = true; if (c.kind === 'heal') this.heal(this.st.hp * 0.15); this.emit('loot', { c }); } }
      else { c.vy -= 20 * dt; c.x += c.vx * dt; c.y = Math.max(p.y + 0.3, c.y + c.vy * dt); c.z += c.vz * dt; }
    }
    this.pickups = this.pickups.filter(c => !c.dead);
  }

  // ------------------------------------------------------------ minds
  tokens() {
    let m = 0, r = 0;
    for (const e of this.ents) if (e.tok && !e.dead) (e.d.ai === 'ranged' || e.d.ai === 'caster' ? r++ : m++);
    this.free = FEEL.tokens ? { m: T.meleeTokens + (this.prof.lvl > 30 ? 1 : 0) - m, r: T.rangedTokens + (this.prof.lvl > 30 ? 1 : 0) - r } : { m: 99, r: 99 };
  }
  moveTo(e, x, z, sp, dt, stopAt = 0) {
    const d = Math.hypot(x - e.x, z - e.z); if (d <= stopAt) { e.speed = damp(e.speed, 0, 10, dt); return d; }
    const a = Math.atan2(x - e.x, z - e.z); e.a = turnTo(e.a, a, e.r > 3 ? 4 : 10, dt);
    const v = Math.min(sp, (d - stopAt) / dt + 0.01); this.slide(e, Math.sin(a) * v * dt, Math.cos(a) * v * dt); e.speed = damp(e.speed, v, 10, dt); return d;
  }
  slide(e, dx, dz) {
    const ox = e.x, oz = e.z; e.x += dx; e.z += dz;
    const k = e.r > 5 ? this.k : 1;
    this.L.push(e, Math.min(e.r, 0.45 * (e.r > 5 ? 12 : e.r > 2 ? 4 : 1.5)), 1.6 * k, 0.6 * k);
    const g = this.L.ground(e.x, e.z, e.y, 0.8 * k);
    if (g < e.y - 3 * k) { e.x = ox; e.z = oz; } else e.y = g;
  }
  separate() {
    const A = this.ents;
    for (let i = 0; i < A.length; i++) {
      const a = A[i]; if (a.npc || a.dead) continue;
      for (let j = i + 1; j < A.length; j++) { const b = A[j]; if (b.npc || b.dead) continue; const dx = b.x - a.x, dz = b.z - a.z, m = (a.r + b.r) * 0.9, d = Math.hypot(dx, dz); if (d < m && d > 1e-4) { const push = (m - d) / d * 0.5, wa = a.boss ? 0.1 : 1, wb = b.boss ? 0.1 : 1; this.slide(a, -dx * push * wa, -dz * push * wa); this.slide(b, dx * push * wb, dz * push * wb); } }
      if (a.team === 1 && !this.p.dead) { const p = this.p, dx = p.x - a.x, dz = p.z - a.z, m = a.r * (a.boss && a.r > 2 * this.k ? 1.15 : 0.8) + p.r * 0.8, d = Math.hypot(dx, dz); if (d < m && d > 1e-4 && Math.abs(p.y - a.y) < 2 * this.k && p.st !== 'dash') { if (a.boss) { p.x += dx / d * (m - d); p.z += dz / d * (m - d); this.L.push(p, p.r); } else this.slide(a, -dx / d * (m - d), -dz / d * (m - d)); } }
    }
  }
  idle(e, dt) {
    const n = e.n; e.stT += dt;
    if (n.orbit) { const a = this.t * 0.1 + e.id; e.x = e.hx + Math.sin(a) * 3; e.z = e.hz + Math.cos(a) * 3; e.y = n.y + Math.sin(a * 2) * 1.5; e.a += dt * 0.3; return; }
    const near = dist(e, this.p) < 4;
    if (n.wander && !near) {
      if (e.goal) { if (this.moveTo(e, e.goal.x, e.goal.z, 1.5, dt, 0.3) < 0.5 || (e.gt -= dt) < 0) { e.goal = null; e.wait = this.R.range(2, 7); } }
      else { e.speed = damp(e.speed, 0, 8, dt); if ((e.wait -= dt) < 0) { e.goal = this.freeSpot(e.hx, e.hz, n.wander, e.y); e.gt = 12; } }
    } else { e.speed = damp(e.speed, 0, 8, dt); if (!n.st && n.pose !== 'dance' && (near || e.story) && !n.still) e.a = turnTo(e.a, dist(e, this.p) < 14 * this.k ? angleTo(e, this.p) : e.ha, 5, dt); }
  }
  think(e, dt) {
    const p = this.p, k = e.d.giant || e.r > 5 ? this.k : 1;
    e.stT += dt; e.cd -= dt;
    if (e.dead) { if (e.stT > T.corpseS) e.gone = true; return; }
    if (Math.abs(e.kx) + Math.abs(e.kz) > 0.05) { this.slide(e, e.kx * dt, e.kz * dt); e.kx = damp(e.kx, 0, 10, dt); e.kz = damp(e.kz, 0, 10, dt); }
    if (e.passive) { e.speed = 0; return; }
    if (e.ally) return this.help(e, dt, k);
    const d = dist(e, p), ai = e.d.ai, ranged = ai === 'ranged' || ai === 'caster';
    const reach = e.r + p.r + 1.3 * k;
    switch (e.st) {
      case 'idle':
        e.speed = damp(e.speed, 0, 8, dt);
        if (d < T.enemyAggroM * k * (e.boss ? 2 : 1) && !p.dead && Math.abs(e.y - p.y) < 10 * k) { e.st = 'chase'; e.stT = 0; e.cd = T.firstAttackDelayS + this.R() * 0.8; this.emit('aggro', { e }); }
        else if ((e.wt = (e.wt ?? this.R() * 5) - dt) < 0) { e.wt = this.R.range(3, 8); e.goal = this.freeSpot(e.hx, e.hz, 4 * k, e.y); }
        else if (e.goal && this.moveTo(e, e.goal.x, e.goal.z, 1.2 * k, dt, 0.3) < 0.5) e.goal = null;
        return;
      case 'return':
        e.hp = Math.min(e.max, e.hp + e.max * 0.3 * dt); e.tok = false;
        if (this.moveTo(e, e.hx, e.hz, e.d.speed * 1.5, dt, 0.5) < 1 || e.stT > 10) { e.st = 'idle'; e.hp = e.max; if (e.stT > 10) { e.x = e.hx; e.z = e.hz; } }
        return;
      case 'stun': e.speed = 0; if (e.stT >= 0) { e.st = 'chase'; e.stT = 0; e.cd = Math.max(e.cd, 0.4); } return;
      case 'recover': e.speed = damp(e.speed, 0, 10, dt); if (e.stT > (e.rec || T.enemyRecoverS)) { e.st = 'chase'; e.stT = 0; e.tok = false; } return;
      case 'wind':
        e.speed = damp(e.speed, 0, 12, dt);
        if (e.stT < e.wind * 0.6) e.a = turnTo(e.a, angleTo(e, p), 8, dt);
        if (e.stT >= e.wind) {
          e.st = 'recover'; e.stT = 0; e.rec = T.enemyRecoverS; e.cd = this.R.range(0.5, 1.6) * (ai === 'swarm' ? 0.8 : 1);
          if (ai === 'ranged') this.shoot(e, 1, p, e.dmg, e.d.col || 'rage', T.enemyBoltSpeedMps * (k > 1 ? 4 : 1), { off: e.shots++ ? this.R.range(-0.04, 0.04) : 0.12 });
          else if (ai === 'melee' || ai === 'swarm') { this.emit('eswing', { e }); if (d < reach + 0.8 * k && Math.abs(wrap(angleTo(e, p) - e.a)) < 1.3) this.hurt(e.dmg, e); }
          e.act = (e.act || 0) + 1; e.struck = this.t;
        }
        return;
      case 'special': return this.special(e, dt, k);
    }
    // chase
    if (p.dead) { e.speed = damp(e.speed, 0, 8, dt); e.tok = false; return; }
    if (!e.hunt && !e.raid && Math.hypot(e.x - e.hx, e.z - e.hz) > T.enemyLeashM * k) { e.st = 'return'; e.stT = 0; return; }
    p.combat = Math.max(p.combat, d < 40 * k ? 3 : 0);
    if (e.hunt && d > 90 * k) { const s = this.freeSpot(p.x, p.z, 25 * k, p.y); Object.assign(e, s); }
    if (e.hunt && (e.chk = (e.chk || 0) + dt) > 3) { // hunters that cannot find a way round step closer
      if (e.lx !== undefined && Math.hypot(e.x - e.lx, e.z - e.lz) < 1 * k && d > (ranged ? 20 : 8) * k) Object.assign(e, this.freeSpot(p.x, p.z, 8 * k, p.y));
      e.chk = 0; e.lx = e.x; e.lz = e.z;
    }
    if (e.boss) return this.boss(e, dt, d, k);
    const want = ranged ? 13 * k : reach * 0.85;
    if (ranged && d < 6 * k && e.cd > 0.3) { const a = angleTo(p, e); this.slide(e, Math.sin(a) * e.d.speed * 0.6 * dt, Math.cos(a) * e.d.speed * 0.6 * dt); e.speed = 3; e.a = turnTo(e.a, a + Math.PI, 8, dt); }
    else if (d > want) {
      // foes without a token circle at a short distance
      const hold = !ranged && this.free.m <= 0 && !e.tok ? 4.5 * k + e.r : want;
      if (d > hold) this.moveTo(e, p.x, p.z, e.d.speed * (e.hunt && d > 30 * k ? 1.8 : 1), dt, hold * 0.95);
      else { const a = angleTo(p, e) + (e.id % 2 ? 1 : -1) * dt * 0.5; this.moveTo(e, p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, 2 * k, dt); e.a = turnTo(e.a, angleTo(e, p), 10, dt); }
    } else { e.speed = damp(e.speed, 0, 10, dt); e.a = turnTo(e.a, angleTo(e, p), 10, dt); }
    if (e.cd <= 0 && d < (ranged ? 26 * k : reach + 0.6 * k)) {
      const slot = ranged ? 'r' : 'm'; if (this.free[slot] <= 0 && ai !== 'brute') return;
      this.free[slot]--; e.tok = true; e.st = 'wind'; e.stT = 0; e.shots ||= 0; e.mode = ai === 'ranged' ? 'shoot' : ai === 'caster' ? 'cast' : 'melee';
      e.wind = T.enemyWindupS * (ai === 'swarm' ? 0.8 : 1);
      if (ai === 'brute') { e.wind = 1.0; const a = angleTo(e, p); this.hazard(e, { x: e.x + Math.sin(a) * reach * 0.8, z: e.z + Math.cos(a) * reach * 0.8, r: 2.6 * (k > 1 ? k * T.giantHazardMul : 1) + e.r * 0.5, dur: e.wind }); }
      if (ai === 'caster') { e.wind = T.telegraphS; this.hazard(e, { x: p.x, y: p.y, z: p.z, r: 2.8 * k, dur: e.wind, dmg: e.dmg * 1.3 }); }
      this.emit('windup', { e });
    }
  }
  boss(e, dt, d, k) {
    const p = this.p, reach = e.r + p.r + 2 * k, rage = e.hp < e.max * 0.5;
    if (rage && !e.raged) { e.raged = true; this.emit('rage', { e }); }
    if (e.cd <= 0 && d < 45 * k) {
      const mv = e.d.moves[e.mv++ % e.d.moves.length]; e.move = mv; e.st = 'special'; e.stT = 0; e.a = angleTo(e, p); e.fired = false;
      const dur = T.bossTelegraphS * (rage ? 0.85 : 1), S = Math.max(1, e.r / 1.5), u = k > 1 ? k * T.giantHazardMul : Math.min(2.2, 0.8 + S * 0.4); e.wind = dur; e.mode = 'cast';
      const H = o => this.hazard(e, { dur, ...o });
      this.emit('bossmove', { e, mv });
      switch (mv) {
        case 'slam': H({ x: p.x, y: p.y, z: p.z, r: 4.5 * u, dmg: e.dmg * 1.8 }); e.mode = 'melee'; break;
        case 'quake': H({ x: e.x, z: e.z, r: e.r + 7 * u, dmg: e.dmg * 1.6 }); H({ shape: 'ring', x: e.x, z: e.z, inner: e.r + 7 * u, r: e.r + 15 * u, dur: dur + 0.9 }); e.wind = dur + 0.9; break;
        case 'nova': H({ shape: 'ring', x: e.x, z: e.z, inner: e.r + 3.5 * u, r: e.r + 16 * u, dur: dur + 0.4, dmg: e.dmg * 1.8 }); e.wind = dur + 0.4; break;
        case 'rain': for (let i = 0; i < 6; i++) { const a = this.R() * 6.28, r = i ? this.R.range(3, 10) * u : 0; H({ x: p.x + Math.cos(a) * r, y: p.y, z: p.z + Math.sin(a) * r, r: 3 * u, dur: dur + i * 0.15 }); } break;
        case 'breath': H({ shape: 'cone', x: e.x, z: e.z, a: e.a, r: e.r + 12 * u, arc: 1.0, dmg: e.dmg * 2 }); break;
        case 'beam': H({ shape: 'line', x: e.x, z: e.z, a: e.a, r: 40 * (k > 1 ? k : u), w: 4 * u, dmg: e.dmg * 2 }); break;
        case 'charge': e.len = Math.min(d + 6 * u, 30 * u); H({ shape: 'line', x: e.x, z: e.z, a: e.a, r: e.len, w: Math.max(3.5 * u, e.r * 1.6), dmg: e.dmg * 1.8 }); e.mode = 'melee'; break;
        case 'volley': e.wind = 0.8; e.mode = 'shoot'; break;
        case 'summon': e.wind = 1; break;
      }
      return;
    }
    const keep = e.r > 2 * k ? reach + e.r * 0.5 : reach; // big bodies hold off far enough to be seen
    if (d > keep) this.moveTo(e, p.x, p.z, e.d.speed, dt, keep * 0.9); else { e.speed = damp(e.speed, 0, 8, dt); e.a = turnTo(e.a, angleTo(e, p), 5, dt); }
  }
  special(e, dt, k) {
    const p = this.p;
    if (e.stT < e.wind) { e.speed = 0; return; }
    if (!e.fired) {
      e.fired = true; e.struck = this.t; e.act = (e.act || 0) + 1;
      if (e.move === 'volley') for (let w = 0; w < 3; w++) this.after(w * 0.35, () => { if (e.dead || e.passive) return; for (let i = -2; i <= 2; i++) this.shoot(e, 1, p, e.dmg * 0.8, e.d.col || 'rage', T.enemyBoltSpeedMps * 0.9 * (k > 1 ? 4 : 1), { off: i * 0.2 + (w % 2) * 0.1 }); });
      if (e.move === 'summon' && this.foes().filter(f => f.add === e).length < 4) for (let i = 0; i < 3; i++) this.spawn(e.d.adds, e.x, e.z, { spread: 5 + e.r, y: e.y, aggro: 1, hpK: 0.6, props: { add: e } });
    }
    if (e.move === 'charge' && e.stT < e.wind + 0.4) { const v = e.len / 0.4; this.slide(e, Math.sin(e.a) * v * dt, Math.cos(e.a) * v * dt); e.speed = v; return; }
    if (e.stT > e.wind + 0.5) { e.st = 'chase'; e.stT = 0; e.cd = (e.raged ? 0.9 : 1.5) + this.R(); }
  }
  help(e, dt, k) {
    const p = this.p; e.hp = e.max;
    let tgt = null, bd = 28 * k;
    for (const f of this.ents) if (f.team === 1 && !f.dead && !f.passive && f.st !== 'idle' && (!f.raid || e.raider)) { const d = dist(f, e) - f.r; if (d < bd && (e.raider || dist(f, p) < 40 * k)) { bd = d; tgt = f; } }
    if (tgt) bd = dist(tgt, e);
    if (e.post) { if (!tgt) { this.moveTo(e, e.post.x, e.post.z, e.d.speed, dt, 1); return; } }
    else if (dist(e, p) > 60 * k) Object.assign(e, this.freeSpot(p.x, p.z, 5 * k, p.y));
    if (e.st === 'recover') { e.speed = 0; if (e.stT > 0.5) { e.st = 'chase'; e.stT = 0; } return; }
    if (tgt) {
      const ranged = e.d.ai === 'ranged', want = ranged ? 14 * k : tgt.r + e.r + 1 * k;
      if (bd > want) this.moveTo(e, tgt.x, tgt.z, e.d.speed, dt, want * 0.9);
      else { e.speed = damp(e.speed, 0, 10, dt); e.a = turnTo(e.a, angleTo(e, tgt), 10, dt); if (e.cd <= 0) { e.cd = this.R.range(0.9, 1.5); e.st = 'recover'; e.stT = 0; e.act = (e.act || 0) + 1; e.struck = this.t; e.mode = ranged ? 'shoot' : 'melee'; if (ranged) this.shoot(e, 0, tgt, e.dmg, e.d.col, 40 * (k > 1 ? 4 : 1), { ally: 1 }); else this.damage(tgt, e.dmg, { ally: 1, from: e }); } }
      return;
    }
    const a = k > 1 ? p.a + (e.slot % 2 ? -1 : 1) * (1.5 + (e.slot >> 1) * 0.6) : p.a + 2.2 + e.slot * 1.1 * (e.slot % 2 ? 1 : -1) + (e.slot % 2 ? 0 : 1.9), r = k > 1 ? 3.2 * k : 2.5 + e.slot * 0.6;
    const gx = p.x + Math.sin(a) * r, gz = p.z + Math.cos(a) * r, d = Math.hypot(gx - e.x, gz - e.z);
    if (d > 1.5 * k || e.speed > 1) this.moveTo(e, gx, gz, Math.min(e.d.speed * 1.6, Math.max(2, d * 2)), dt, 0.6 * k); else e.speed = damp(e.speed, 0, 10, dt);
  }
}
export function inLine(o, x, z, a, len, hw) {
  const dx = o.x - x, dz = o.z - z, s = Math.sin(a), c = Math.cos(a), f = dx * s + dz * c, l = dx * c - dz * s;
  return f > -1 && f < len + (o.r || 0) * 0.5 && Math.abs(l) < hw + (o.team === 1 ? o.r * 0.7 : 0);
}
