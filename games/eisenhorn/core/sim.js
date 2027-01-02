// Real-time simulation for every on-foot beat: combat, investigation, stealth and pursuit.
// No rendering here. The view reads state and drains `events`.
import { T } from './tuning.js';
import { FOES, BOSSES, MOVES, bossHp, stats } from './data.js';
import { clamp, wrap, approach, dist, rng } from './util.js';
import { makeLayout, collide, blocked } from './layout.js';

const sec = ms => ms / 1000;
const NONCOMBAT = new Set(['Aemos', 'Ungish', 'Jarat', 'Lowink', 'Crezia']);
export const isAlly = n => !NONCOMBAT.has(n);

export class Sim {
  constructor(beat, o = {}) {
    this.beat = beat; this.o = o;
    this.R = rng(o.seed ?? beat.goal);
    this.L = o.layout || makeLayout(beat, o.seed ?? beat.goal);
    this.kind = this.L.kind;
    this.diff = T.difficulty[o.difficulty] || T.difficulty.normal;
    this.S = stats(o.save || { rad: T.radStart, trust: 60, perks: {} });
    this.gifts = o.gifts || {};
    this.quick = !!o.quick;
    this.psyker = !beat.hero && beat.mode !== 'null';
    this.mode = beat.mode || '';
    this.t = 0; this.events = []; this.done = false; this.failed = false; this.cause = '';
    this.score = 0; this.kills = 0; this.radGain = 0; this.found = 0; this.stop = 0; this.slow = 0;
    this.foes = []; this.allies = []; this.bolts = []; this.zones = []; this.clues = []; this.nid = 1;
    this.buf = null; this.tokens = { m: 0, r: 0 };
    const L = this.L;
    this.p = { x: L.start.x, z: L.start.z, vx: 0, vz: 0, yaw: Math.PI, hp: this.S.hpMax, max: this.S.hpMax, will: T.willMax, peril: o.peril || 0,
      st: 'move', stT: 0, comboT: 9, act: 0, inv: 0, dodgeCd: 0, shotCd: 0, ammo: this.S.mag, reload: 0, willCd: 0, forbidCd: this.mode === 'unleash' ? 0 : 2,
      sight: 0, riposte: 0, kx: 0, kz: 0, r: T.bodyRadiusM, speed: 0, lastHit: 9 };
    this.combat = this.kind === 'arena';
    this.scale = o.scale || 1;
    this.setup();
  }

  emit(type, d = {}) { d.type = type; this.events.push(d); if (this.events.length > 200) this.events.shift(); }
  addScore(n, why) { n = Math.round(n); this.score += n; this.emit('score', { n, why }); }

  setup() {
    const b = this.beat, L = this.L;
    if (this.kind === 'arena') {
      this.waves = (b.foes || []).map(w => w.flatMap(([k, n]) => Array(this.quick ? 1 : n + (n >= 2 && this.mode !== 'train' ? Math.round(n * T.reinforce * (b.boss ? 0.5 : 1)) : 0)).fill(k)));
      if (this.quick) this.waves = this.waves.slice(0, 1).map(w => w.slice(0, 1));
      this.wave = -1; this.waveT = 0.6;
      if (this.mode === 'survive') this.surviveT = this.quick ? 3 : T.surviveSec;
      if (b.boss) this.bossPending = true;
      for (const c of L.cast) if (isAlly(c.name) && this.allies.length < 3 && !(b.boss && b.boss.name.includes(c.name))) this.addAlly(c.name, c.x, c.z);
      if (this.mode === 'necroteuch') this.emit('hint', { text: 'Mandragore is too strong. Wear him down, then use the Necroteuch.' });
    } else if (this.kind === 'search') {
      this.clues = (b.clues || []).map((c, i) => ({ ...c, ...L.spots[i], i, got: false, seen: !c.h || !this.psyker }));
      this.idle = 0;
      for (const c of L.cast.slice(0, 3)) this.addAlly(c.name, c.x, c.z, true);
    } else if (this.kind === 'sneak') {
      const kinds = (b.foes || []).flat().flatMap(([k, n]) => Array(n).fill(k));
      L.spawns.forEach((s, i) => {
        const f = this.spawn(kinds[i] || 'soldier', s.x, s.z);
        Object.assign(f, { guard: true, ax: s.x, az: s.z, bx: s.x2, bz: s.z2, leg: 1, wait: this.R.range(0, 1.5), st: 'patrol' });
        f.yaw = Math.atan2(s.x2 - s.x, s.z2 - s.z);
        const u = this.R.range(0.1, 0.7); f.x = s.x + (s.x2 - s.x) * u; f.z = s.z + (s.z2 - s.z) * u;
      });
      this.alarm = 0;
      if (this.quick) { this.p.z = L.exit.z + 6; this.foes.length = 0; }
    } else if (this.kind === 'run') {
      this.hazT = 2; this.gap = 0.3; // 0 caught/lost .. 1 safe
      this.quarry = { x: 0, z: this.p.z - T.chaseGapM, yaw: Math.PI, speed: 0 };
      if (this.quick) this.p.z = L.exit.z + 8;
      this.quarry.z = this.p.z + (this.mode === 'flee' ? 12 : -T.chaseGapM);
      this.guide = this.mode !== 'flee' && L.cast.find(c => b.goal.includes(c.name))?.name;
      for (const c of L.cast.filter(c => c.name !== this.guide).slice(0, 2)) this.addAlly(c.name, c.x, this.p.z + 1, true);
    }
  }

  addAlly(name, x, z, passive = false) {
    const a = { id: this.nid++, name, x, z, yaw: Math.PI, speed: 0, cd: this.R.range(0.5, 1.5), st: 'move', stT: 0, passive, r: 0.35, slot: this.allies.length };
    collide(this.L, a, 0.4); this.allies.push(a); return a;
  }

  spawn(kind, x, z, extra = {}) {
    const d = FOES[kind] || FOES.thug;
    const hp = d.hp * T.foeHp * T.gruntHp * this.diff.hp * this.scale * (this.quick ? 0.2 : 1);
    const f = { id: this.nid++, kind, d, x, z, yaw: 0, hp, max: hp, shield: (d.shield || 0) * this.scale, r: d.r || 0.4, st: 'move', stT: 0, cd: this.R.range(0.6, 1.6),
      kx: 0, kz: 0, speed: 0, strafe: this.R.chance(0.5) ? 1 : -1, strafeT: 0, shots: 0, born: this.t, ...extra };
    f.yaw = Math.atan2(this.p.x - x, this.p.z - z);
    collide(this.L, f, f.r); this.foes.push(f); return f;
  }

  spawnBoss() {
    const B = this.beat.boss, kit = BOSSES[B.arch] || BOSSES.brute, at = this.L.bossAt;
    let hp = bossHp(B.tier) * this.diff.hp * (this.quick ? 0.08 : 1);
    if (this.mode === 'spar') hp *= 0.6;
    const f = this.spawn(kit.base, at.x, at.z, { boss: true, name: B.name, arch: B.arch, tier: B.tier, kit, hp, max: hp, r: kit.r || FOES[kit.base].r || 0.5, shield: 0, cd: 1.2, phase: 1, mi: this.R.int(0, 3) });
    if (this.mode === 'survive') f.immortal = true;
    if (this.mode === 'unleash' && B.arch === 'titan') f.warded = true;
    if (this.mode === 'necroteuch') f.warded = true;
    this.boss = f; this.bossPending = false;
    this.emit('boss', { f });
    return f;
  }

  // ------------------------------------------------------------ input
  press(a) {
    if (this.done || this.failed) return;
    if (!this.tryAct(a)) {
      if (T.on.buffer && ['strike', 'dodge', 'shoot', 'will', 'forbid'].includes(a) && this.busy()) this.buf = { a, t: sec(T.bufferMs) };
      else if (a !== 'strike' || this.combat) this.emit('deny', { a });
    }
  }
  busy() { return this.p.st !== 'move' || this.p.shotCd > 0; }

  tryAct(a) {
    const p = this.p;
    const free = p.st === 'move' || p.st === 'shoot' || (p.st === 'strike' && p.stT >= sec(T.combo[p.act].cancelMs)) || (p.st === 'use');
    if (a === 'dodge') {
      if (p.dodgeCd > 0 || p.st === 'dodge' || p.st === 'forbid' || p.st === 'dead') return false;
      this.startDodge(); return true;
    }
    if (a === 'use') return this.interact();
    if (!free) return false;
    switch (a) {
      case 'strike':
        if (!this.combat) return this.kind === 'search' ? this.interact() : this.kind === 'sneak' ? this.takedown() : false;
        this.startStrike(); return true;
      case 'shoot': return this.combat && this.shoot();
      case 'will': return this.useWill();
      case 'forbid': return this.combat && this.forbid();
    }
    return false;
  }

  setSt(e, st) { e.st = st; e.stT = 0; }
  live() { return this.foes.filter(f => f.st !== 'dead'); }

  aimDir() {
    const i = this.input || {};
    if (i.aim) return Math.atan2(i.aim.x - this.p.x, i.aim.z - this.p.z);
    if (Math.hypot(i.mx || 0, i.mz || 0) > 0.2) return Math.atan2(i.mx, i.mz);
    return this.p.yaw;
  }
  pick(range, coneDeg, dir = this.aimDir()) {
    let best = null, bs = 1e9; const cone = coneDeg * Math.PI / 180;
    for (const f of this.foes) {
      if (f.st === 'dead' || f.hidden) continue;
      const d = dist(f, this.p) - f.r; if (d > range) continue;
      const a = Math.abs(wrap(Math.atan2(f.x - this.p.x, f.z - this.p.z) - dir));
      if (a > cone && d > 1.5) continue;
      const s = d + a * 4; if (s < bs) { bs = s; best = f; }
    }
    return best;
  }

  // ------------------------------------------------------------ player actions
  startDodge() {
    const p = this.p, i = this.input || {};
    let dx = i.mx || 0, dz = i.mz || 0; const l = Math.hypot(dx, dz);
    if (l < 0.2) { dx = -Math.sin(p.yaw); dz = -Math.cos(p.yaw); } else { dx /= l; dz /= l; }
    p.dx = dx; p.dz = dz; p.yaw = Math.atan2(dx, dz);
    this.setSt(p, 'dodge'); p.inv = Math.max(p.inv, sec(T.dodgeIFramesMs)); p.dodgeCd = sec(T.dodgeMs + T.dodgeCooldownMs); p.perfect = false;
    if (this.S.dodgeWill) p.will = Math.min(T.willMax, p.will + this.S.dodgeWill);
    this.emit('dodge', { x: p.x, z: p.z });
  }

  startStrike() {
    const p = this.p;
    p.act = p.comboT < sec(T.comboResetMs) ? (p.act + 1) % 3 : 0;
    if (!this.swung) p.act = 0; this.swung = true;
    const c = T.combo[p.act];
    let dir = this.aimDir(); p.lunge = 0; p.target = null;
    if (T.on.magnet) {
      const f = this.pick(T.magnetRangeM, T.magnetConeDeg, dir) || (!this.input?.aim && this.pick(3, 180, dir));
      if (f) { dir = Math.atan2(f.x - p.x, f.z - p.z); p.target = f; p.lunge = clamp(dist(f, p) - f.r - 1.3, 0, T.lungeMaxM); }
    }
    p.yaw = dir; p.hitDone = false; this.setSt(p, 'strike'); p.comboT = 0;
    this.emit('swing', { act: p.act });
  }

  landStrike() {
    const p = this.p, c = T.combo[p.act]; let hit = 0;
    for (const f of this.foes) {
      if (f.st === 'dead' || f.hidden) continue;
      const d = dist(f, p) - f.r; if (d > c.reachM) continue;
      const a = Math.abs(wrap(Math.atan2(f.x - p.x, f.z - p.z) - p.yaw));
      if (a > c.arcDeg * Math.PI / 360 && d > 0.8) continue;
      this.damage(f, c.dmg * this.S.melee * (p.riposte > 0 ? T.ripostePow : 1), 'melee', c.push); hit++;
    }
    if (hit && this.S.zeal) p.hp = Math.min(p.max, p.hp + this.S.zeal);
    if (hit) { p.will = Math.min(T.willMax, p.will + T.willPerHit * Math.min(hit, 3)); this.hitStop(c.stopMs); }
    this.deflect();
  }
  deflect() {
    const p = this.p;
    for (const b of this.bolts) {
      if (b.own || b.dead || dist(b, p) > 2.6) continue;
      if (Math.abs(wrap(Math.atan2(b.x - p.x, b.z - p.z) - p.yaw)) > 1.3) continue;
      b.own = true; b.dmg *= 2.5; b.life = 2;
      const src = b.src && b.src.st !== 'dead' ? b.src : null;
      const sp = Math.hypot(b.vx, b.vz) * 1.4, a = src ? Math.atan2(src.x - b.x, src.z - b.z) : Math.atan2(-b.vx, -b.vz);
      b.vx = Math.sin(a) * sp; b.vz = Math.cos(a) * sp; b.home = 0;
      this.emit('deflect', { x: b.x, z: b.z }); this.hitStop(40); p.will = Math.min(T.willMax, p.will + 5);
    }
  }
  hitStop(ms) { if (T.on.hitStop) this.stop = Math.max(this.stop, sec(ms)); }

  shoot() {
    const p = this.p;
    if (p.shotCd > 0 || p.reload > 0) return false;
    let dir = this.aimDir();
    const f = T.on.aimAssist || !this.input?.aim ? this.pick(T.shotRangeM, this.input?.aim ? 10 : this.input?.touch ? 180 : 60, dir) : null;
    if (f) dir = Math.atan2(f.x - p.x, f.z - p.z);
    p.yaw = dir; p.shotCd = sec(T.shotCooldownMs); p.ammo--;
    if (p.ammo <= 0) { p.reload = sec(T.reloadMs); this.emit('reload'); }
    this.setSt(p, 'shoot');
    // hitscan against the first body or wall along the line
    const dx = Math.sin(dir), dz = Math.cos(dir); let best = f, bd = f ? dist(f, p) : T.shotRangeM;
    if (!best) for (const e of this.foes) {
      if (e.st === 'dead' || e.hidden) continue;
      const t = (e.x - p.x) * dx + (e.z - p.z) * dz; if (t < 0 || t > bd) continue;
      if (Math.abs((e.x - p.x) * dz - (e.z - p.z) * dx) < e.r + 0.3) { best = e; bd = t; }
    }
    for (let t = 1; t < bd; t += 0.5) if (blocked(this.L, p.x + dx * t, p.z + dz * t, p.x + dx * t, p.z + dz * t)) { bd = t; best = null; break; }
    this.emit('shoot', { x: p.x, z: p.z, tx: p.x + dx * bd, tz: p.z + dz * bd, hit: !!best });
    if (best) { this.damage(best, T.shotDmg * this.S.shot, 'shot', 1); p.will = Math.min(T.willMax, p.will + 1.5); }
    return true;
  }

  useWill() {
    const p = this.p;
    if (p.willCd > 0) return false;
    if (this.kind === 'search') {
      p.willCd = 1; p.sight = sec(T.sightMs); this.setSt(p, 'cast');
      let n = 0; for (const c of this.clues) if (!c.seen && dist(c, p) < T.sightRangeM) { c.seen = true; n++; this.emit('reveal', { c }); }
      this.emit('sight', { n }); return true;
    }
    if (!this.psyker) { if (this.mode === 'null') this.emit('hint', { text: 'Your powers are smothered here.' }); return false; }
    if (this.mode === 'necroteuch' && this.boss?.exposed) return this.forbid();
    if (p.will < this.S.willCost) return false;
    if (this.kind === 'sneak' && !this.combat) {
      const f = this.pick(14, 180); if (!f) return false;
      p.will -= this.S.willCost; p.willCd = sec(T.willCooldownMs); p.yaw = Math.atan2(f.x - p.x, f.z - p.z); this.setSt(p, 'cast');
      this.setSt(f, 'stun'); f.stunT = sec(T.distractMs); this.alarm = Math.max(0, this.alarm - 0.4);
      this.emit('will', { x: p.x, z: p.z, yaw: p.yaw, hits: [f] }); return true;
    }
    if (!this.combat) return false;
    const f0 = this.pick(T.willRangeM + 2, 70) || this.pick(T.willRangeM, 180);
    if (f0) p.yaw = Math.atan2(f0.x - p.x, f0.z - p.z);
    p.will -= this.S.willCost; p.willCd = sec(T.willCooldownMs); this.setSt(p, 'cast');
    const hits = [];
    for (const f of this.foes) {
      if (f.st === 'dead' || f.hidden) continue;
      const d = dist(f, p) - f.r; if (d > T.willRangeM) continue;
      if (Math.abs(wrap(Math.atan2(f.x - p.x, f.z - p.z) - p.yaw)) > T.willArcDeg * Math.PI / 360 && d > 2.5) continue;
      hits.push(f);
    }
    const chain = [];
    if (this.gifts.staff && hits.length) {
      let from = hits[0];
      for (let i = 0; i < T.staffChain; i++) {
        const n = this.foes.filter(f => f.st !== 'dead' && !hits.includes(f) && !chain.includes(f) && dist(f, from) < 8).sort((a, b) => dist(a, from) - dist(b, from))[0];
        if (!n) break; chain.push(n); from = n;
      }
    }
    this.emit('will', { x: p.x, z: p.z, yaw: p.yaw, hits, chain });
    for (const f of hits) {
      f.shield = 0; f.guardDown = 3;
      this.damage(f, T.willDmg * this.S.willPow * (this.gifts.staff ? 1.5 : 1), 'will', 5);
      if (f.st !== 'dead') this.stun(f, sec(T.willStunMs) * this.S.stun * (f.boss ? 0.35 : 1));
    }
    for (const f of chain) { this.damage(f, T.staffChainDmg * this.S.willPow, 'will', 3); if (f.st !== 'dead') this.stun(f, 0.8); }
    for (const b of this.bolts) if (!b.own && dist(b, p) < T.willRangeM) b.dead = true;
    return true;
  }

  canForbid() { return this.combat && !this.beat.hero && this.mode !== 'null' && this.mode !== 'spar' && this.mode !== 'train'; }
  forbid() {
    const p = this.p;
    if (!this.canForbid()) return false;
    if (this.mode === 'necroteuch') {
      if (!this.boss?.exposed) { this.emit('hint', { text: 'Not yet. Wear Mandragore down first.' }); return false; }
      this.setSt(p, 'forbid'); p.inv = 2; this.emit('forbidWind', { x: p.x, z: p.z, story: true }); return true;
    }
    if (p.forbidCd > 0) return false;
    this.setSt(p, 'forbid'); p.inv = Math.max(p.inv, 0.8);
    p.forbidCd = this.mode === 'unleash' ? 2.5 : sec(T.forbidCooldownMs) * this.S.forbidCd;
    this.emit('forbidWind', { x: p.x, z: p.z });
    return true;
  }
  // Would the next use of forbidden power, taken as soon as it is ready, overreach?
  overreach() { const p = this.p; return p.peril > 0 && p.peril - p.forbidCd * T.perilDecayPerSec + T.perilPerUse * this.S.peril >= 100; }
  releaseForbid() {
    const p = this.p, story = this.mode === 'unleash' || this.mode === 'necroteuch';
    const R = story ? 40 : T.forbidRadiusM;
    this.emit('forbid', { x: p.x, z: p.z, r: Math.min(R, 14), story });
    this.hitStop(120);
    for (const f of this.foes) {
      if (f.st === 'dead' || dist(f, p) - f.r > R) continue;
      f.shield = 0; f.guardDown = 3; f.hidden = false;
      let dmg = T.forbidDmg * this.S.forbidPow;
      if (story) dmg = f.boss ? (this.mode === 'necroteuch' ? f.hp + 1 : f.max * 0.26) : f.hp + 1;
      this.damage(f, dmg, 'forbid', 10);
      if (f.st !== 'dead') this.stun(f, f.boss ? 1.2 : 2, !f.boss);
    }
    for (const b of this.bolts) if (!b.own) b.dead = true;
    this.zones = this.zones.filter(z => z.own);
    if (story) return;
    p.hp = Math.min(p.max, p.hp + this.S.heal);
    const g = Math.min(T.forbidRad, T.forbidRadCapPerBeat - this.radGain);
    if (g > 0) { this.radGain += g; this.emit('rad', { n: g }); }
    if (this.gifts.daemon && !this.allies.some(a => a.summon)) { const a = this.addAlly('Cherubael', p.x + 1.5, p.z); a.summon = sec(T.summonMs); this.emit('summon', { a }); }
    p.peril += T.perilPerUse * this.S.peril;
    if (p.peril < 100 && this.overreach()) this.emit('peril');
    if (p.peril >= 100) {
      p.peril = 40; p.hp = Math.max(1, p.hp - T.backlashDmg);
      this.emit('backlash', { x: p.x, z: p.z });
      const a = this.R.range(0, 6.28); const f = this.spawn('spawn', p.x + Math.sin(a) * 5, p.z + Math.cos(a) * 5); this.emit('spawned', { f });
    }
  }

  nearestClue() {
    let best = null, bd = T.interactRangeM;
    for (const c of this.clues) { if (c.got || !c.seen) continue; const d = dist(c, this.p); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  interact() {
    const p = this.p;
    if (this.kind === 'sneak' && !this.combat) return this.takedown();
    const c = this.nearestClue(); if (!c) return false;
    c.got = true; this.found++; this.idle = 0;
    p.yaw = Math.atan2(c.x - p.x, c.z - p.z); this.setSt(p, 'use'); p.low = ['mark', 'body', 'gear', 'crate'].includes(c.p);
    this.addScore((c.h ? T.hiddenScore : T.clueScore) * this.S.insight, 'clue');
    this.emit('clue', { c });
    return true;
  }
  get cluesLeft() { return this.clues.filter(c => !c.got && !c.h).length; }
  finishSearch() { if (this.kind === 'search' && !this.cluesLeft && !this.done) this.win(); }

  takedownTarget() { return this.foes.find(f => f.st !== 'dead' && dist(f, this.p) < 2.2 && (f.st === 'stun' || Math.abs(wrap(Math.atan2(this.p.x - f.x, this.p.z - f.z) - f.yaw)) > 1.2)); }
  takedown() {
    const f = this.takedownTarget(); if (!f) return false;
    const p = this.p; p.yaw = Math.atan2(f.x - p.x, f.z - p.z); p.act = 2; p.hitDone = true; p.lunge = 0; this.setSt(p, 'strike');
    this.emit('swing', { act: 2 }); this.damage(f, 9999, 'melee', 2); return true;
  }

  // ------------------------------------------------------------ resuming
  // Evidence already gathered before the player left.
  restoreClues(mask) {
    for (const c of this.clues) if (c.i < 16 && mask & (1 << c.i) && !c.got) { c.got = c.seen = true; this.found++; this.score += Math.round((c.h ? T.hiddenScore : T.clueScore) * this.S.insight); }
    if (this.kind === 'search' && this.found && this.clues.every(c => c.got)) this.finishSearch();
    this.events.length = 0;
  }
  get clueMask() { return this.clues.reduce((m, c) => (c.got && c.i < 16 ? m | (1 << c.i) : m), 0); }
  // The field as it stands once this scene's action is over.
  settle() {
    this.done = true; this.foes = []; this.bossPending = false; this.events.length = 0;
    for (const c of this.clues) c.got = c.seen = true;
    const e = this.L.exit;
    if (e) {
      const dz = e.z + 2 - this.p.z, dx = e.x - this.p.x;
      this.p.x += dx; this.p.z += dz; collide(this.L, this.p, this.p.r);
      for (const a of this.allies) { a.x = this.p.x + (a.slot % 2 ? 1.6 : -1.6); a.z = this.p.z + 1.2 + a.slot * 0.5; collide(this.L, a, 0.4); }
    }
  }

  // ------------------------------------------------------------ co-op
  bless(sec_) { this.sanction = sec_; this.p.hp = Math.min(this.p.max, this.p.hp + this.p.max * 0.3); this.emit('sanction'); }
  // A fellow inquisitor's blow in the same scene. frac is the share of that foe's health.
  peerHit(id, frac) {
    const f = this.foes.find(f => f.id === id && f.st !== 'dead'); if (!f || f.hidden) return;
    if (f.warded && !f.exposed && this.mode === 'unleash') return;
    this.damage(f, f.max * Math.min(0.5, frac) / (f.d.armor || 1), 'net', 0, f);
  }
  peerClue(i) {
    const c = this.clues[i]; if (!c || c.got || this.done) return false;
    c.got = c.seen = true; this.found++; this.idle = 0; this.emit('clue', { c, shared: true }); return true;
  }

  // ------------------------------------------------------------ damage
  stun(f, t, down = false) {
    if (f.boss && f.stunGuard > 0) return;
    this.release(f); this.setSt(f, 'stun'); f.stunT = t; f.down = down; f.move = null;
    if (f.boss) f.stunGuard = t + 4;
  }
  release(f) { if (f.tok) { this.tokens[f.tok]--; f.tok = null; } }

  damage(f, n, how, push = 0, from = this.p) {
    if (f.st === 'dead') return;
    if (f.d.armor && how !== 'forbid' && how !== 'will') n *= f.d.armor;
    if (f.kit?.guard && !(f.guardDown > 0) && f.st === 'move' && how !== 'forbid' && how !== 'will' && how !== 'ally') {
      f.guardN = (f.guardN || 0) + 1;
      if (f.guardN % 4 !== 0 && this.R.chance(0.6)) { n *= 0.25; this.emit('guard', { f }); }
    }
    if (f.st === 'stun' || f.st === 'rec') n *= 1.25;
    if (f.shield > 0) { const a = Math.min(f.shield, n); f.shield -= a; n -= a; if (f.shield <= 0) this.emit('shieldBreak', { f }); }
    if (f.warded) {
      if (this.mode === 'necroteuch') { if (how !== 'forbid') { n = Math.min(n, Math.max(0, f.hp - f.max * 0.5)); if (f.hp - n <= f.max * 0.5 + 0.01 && !f.exposed) { f.exposed = true; this.emit('exposed', { f }); } } }
      else if (how !== 'forbid') n *= 0.05;
    }
    if (this.sanction > 0 && how !== 'net' && how !== 'ally') n *= T.sanctionPow;
    if ((f.remote || this.coop) && how !== 'net' && how !== 'ally') this.emit('netHit', { f, n });
    f.hp -= n;
    if (f.immortal) f.hp = Math.max(f.hp, f.max * 0.3);
    this.emit('hit', { f, n, how, x: f.x, z: f.z });
    if (!f.boss && !f.kit?.static) { const a = Math.atan2(f.x - from.x, f.z - from.z); f.kx = Math.sin(a) * push; f.kz = Math.cos(a) * push; }
    if (f.hp <= 0) return this.kill(f, how);
    if (!f.boss && how === 'melee' && f.d.kind !== 'heavy' && !(f.poise > this.t) && (push > 5 || f.st === 'move')) { this.release(f); this.setSt(f, 'hurt'); f.poise = this.t + T.gruntPoiseSec; }
    if (f.boss && f.phase === 1 && f.hp < f.max * 0.5 && f.tier >= 3) { f.phase = 2; this.emit('phase', { f }); }
  }
  kill(f, how) {
    this.release(f); f.hp = 0; this.setSt(f, 'dead'); f.hidden = false; this.kills++;
    this.addScore((f.boss ? T.bossScore * f.tier / 2 : T.killScore) * (how === 'net' && !f.remote ? 0.5 : 1), 'kill');
    if (how === 'net' && !f.remote) { this.emit('kill', { f, how }); this.afterKill(f, how); return; }
    if (this.S.killHeal && how === 'melee') this.p.hp = Math.min(this.p.max, this.p.hp + this.S.killHeal);
    else if (how !== 'ally') this.p.hp = Math.min(this.p.max, this.p.hp + T.killHeal);
    this.emit('kill', { f, how });
    this.afterKill(f, how);
  }
  afterKill(f, how) {
    if (how !== 'ally' && how !== 'net') this.hitStop(T.killStopMs);
    const last = !this.live().length && this.wave >= (this.waves?.length ?? 0) - 1 && !this.bossPending;
    if ((f.boss || (last && this.combat)) && T.on.slowMo) this.slow = sec(T.slowMoMs) * (f.boss ? 2 : 1.2);
    if (f.boss) { for (const o of this.foes) if (o.summoned && o.st !== 'dead') { this.release(o); this.setSt(o, 'dead'); } this.zones = []; this.bolts = []; }
  }

  hurt(n, src, cause) {
    const p = this.p;
    if (p.st === 'dead' || this.done || this.god) return false;
    if (p.st === 'dodge' && p.stT < sec(this.S.perfect) + 0.08 && !p.perfect) {
      p.perfect = true; p.will = Math.min(T.willMax, p.will + T.perfectWill);
      if (T.on.slowMo) this.slow = sec(T.slowMoMs);
      p.riposte = sec(T.riposteMs);
      this.emit('perfect'); this.addScore(25, 'perfect');
    }
    if (p.inv > 0) return false;
    n *= this.diff.dmg * this.S.armor * (this.relief || 1) * (this.kind === 'run' ? 1 : T.foeDmg);
    const by = src?.src || src;
    if (by?.d && !by.boss && !this.boss && !this.external) n *= 1 + (T.gruntDmg - 1) * clamp((this.scale - 0.85) / 0.1, 0, 1);
    if (!this.psyker && this.kind !== 'run') n *= T.mortalDmg;
    if (this.mode === 'train' || this.mode === 'spar') n *= 0.6;
    else if (this.mode === 'survive') n *= T.surviveDmg;
    if (p.hp < p.max * 0.3) n *= T.lowHpArmor;
    if (T.on.lastStand && n >= p.hp && p.hp > p.max * T.lastStandFrac) n = p.hp - 1;
    p.hp -= n; p.inv = sec(T.mercyMs) * (n < 8 ? 0.4 : 1); p.lastHit = 0;
    if (src) { const a = Math.atan2(p.x - src.x, p.z - src.z); p.kx = Math.sin(a) * 5; p.kz = Math.cos(a) * 5; }
    this.emit('hurt', { n, src, cause });
    if (p.hp <= 0) { p.hp = 0; this.setSt(p, 'dead'); this.buf = null; this.cause = cause || 'Slain'; this.failT = 1.6; this.emit('died', { cause: this.cause }); }
    else if (n > 12 && p.st !== 'forbid') this.setSt(p, 'hurt');
    return true;
  }

  win() { if (this.done) return; this.done = true; this.buf = null; this.addScore(T.beatScore, 'beat'); this.emit('won'); }

  // ------------------------------------------------------------ frame
  update(dt, input = {}) {
    this.input = input;
    if (this.stop > 0) { this.stop -= dt; return; }
    if (this.slow > 0) { this.slow -= dt; dt *= T.slowMoScale; }
    this.t += dt;
    if (this.sanction > 0) { this.sanction = Math.max(0, this.sanction - dt); this.p.will = Math.min(T.willMax, this.p.will + 10 * dt); }
    this.stepPlayer(dt, input);
    if (this.p.st === 'dead') { this.failT -= dt; if (this.failT <= 0 && !this.failed) { this.failed = true; this.emit('failed', { cause: this.cause }); } }
    for (const f of this.foes) this.stepFoe(f, dt);
    for (const a of this.allies) this.stepAlly(a, dt);
    if (this.allies.some(a => a.gone)) this.allies = this.allies.filter(a => !a.gone);
    this.stepBolts(dt); this.stepZones(dt);
    if (this.done || this.p.st === 'dead') return;
    if (this.kind === 'arena') this.stepWaves(dt);
    else if (this.kind === 'search') this.stepSearch(dt);
    else if (this.kind === 'sneak') this.stepSneak(dt);
    else if (this.kind === 'run') this.stepRun(dt);
  }

  stepPlayer(dt, i) {
    const p = this.p;
    p.stT += dt; p.comboT += p.st === 'strike' ? 0 : dt; p.lastHit += dt;
    for (const k of ['inv', 'dodgeCd', 'shotCd', 'willCd', 'forbidCd', 'sight', 'riposte']) p[k] = Math.max(0, p[k] - dt);
    if (p.reload > 0) { p.reload -= dt; if (p.reload <= 0) { p.reload = 0; p.ammo = this.S.mag; } }
    else if (p.ammo < this.S.mag && p.st !== 'shoot') { p.trickle = (p.trickle || 0) + dt; if (p.trickle > 1.2) { p.ammo++; p.trickle = 0.6; } }
    p.will = Math.min(T.willMax, p.will + T.willRegenPerSec * this.S.willRegen * dt);
    p.peril = Math.max(0, p.peril - T.perilDecayPerSec * dt);
    if (p.st === 'dead') { p.speed = 0; return; }

    if (this.buf) { this.buf.t -= dt; if (this.tryAct(this.buf.a) || this.buf.t <= 0) this.buf = null; }

    let mx = i.mx || 0, mz = i.mz || 0; const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    let top = this.kind === 'search' || this.kind === 'stage' ? T.walkSpeedMps * 1.25 : T.runSpeedMps;
    if (this.kind === 'sneak' && !this.combat) top = i.walk ? T.sneakSpeedMps : T.runSpeedMps * 0.8;
    if (this.kind === 'run') top = T.runSpeedMps * 1.25;
    if (this.o.limp) top *= 0.85;
    let ctl = 1;
    switch (p.st) {
      case 'strike': {
        const c = T.combo[p.act]; ctl = 0;
        if (p.stT < sec(c.leadMs) && p.lunge > 0) { const s = p.lunge / sec(c.leadMs); p.x += Math.sin(p.yaw) * s * dt; p.z += Math.cos(p.yaw) * s * dt; }
        if (!p.hitDone && p.stT >= sec(c.leadMs)) { p.hitDone = true; this.landStrike(); }
        if (p.hitDone && p.stT < sec(T.deflectWindowMs) && this.combat) this.deflect();
        if (p.stT >= sec(c.durMs) || (p.stT > sec(c.cancelMs) + 0.08 && ml > 0.3 && !this.buf)) this.setSt(p, 'move');
        break;
      }
      case 'dodge': ctl = 0; { const k = 1 - 0.5 * (p.stT / sec(T.dodgeMs)); p.vx = p.dx * T.dodgeSpeedMps * k; p.vz = p.dz * T.dodgeSpeedMps * k; }
        if (p.stT >= sec(T.dodgeMs)) { this.setSt(p, 'move'); p.vx *= 0.4; p.vz *= 0.4; } break;
      case 'shoot': ctl = 0.6; if (p.stT > 0.3) this.setSt(p, 'move'); break;
      case 'cast': ctl = 0.2; if (p.stT > 0.35) this.setSt(p, 'move'); break;
      case 'forbid': ctl = 0; if (!p.released && p.stT >= sec(T.forbidWindMs)) { p.released = true; this.releaseForbid(); } if (p.stT > 0.7) { p.released = false; this.setSt(p, 'move'); } break;
      case 'hurt': ctl = 0.3; if (p.stT > 0.25) this.setSt(p, 'move'); break;
      case 'use': ctl = 0; if (p.stT > 0.6 || (p.stT > 0.25 && ml > 0.3)) this.setSt(p, 'move'); break;
    }
    if (p.st !== 'dodge') {
      const tx = mx * top * ctl, tz = mz * top * ctl;
      const turning = tx * p.vx + tz * p.vz < 0;
      const rate = top / (ml > 0.1 ? T.accelSec : T.stopSec) * (turning ? T.turnBoost : 1) * dt;
      p.vx = approach(p.vx, tx, rate); p.vz = approach(p.vz, tz, rate);
      if (p.st === 'move' && ml > 0.15) p.yaw = Math.atan2(mx, mz);
    }
    p.x += (p.vx + p.kx) * dt; p.z += (p.vz + p.kz) * dt;
    const kd = Math.exp(-10 * dt); p.kx *= kd; p.kz *= kd;
    for (const f of this.foes) {
      if (f.st === 'dead' || f.hidden || p.st === 'dodge') continue;
      const d = dist(f, p), m = f.r + p.r;
      if (d < m && d > 1e-4) { const push = (m - d) * (f.boss ? 1 : 0.5); p.x += (p.x - f.x) / d * push; p.z += (p.z - f.z) / d * push; if (!f.boss) { f.x -= (p.x - f.x) / d * push; f.z -= (p.z - f.z) / d * push; } }
    }
    collide(this.L, p, p.r);
    p.speed = Math.hypot(p.vx, p.vz);
  }

  // ------------------------------------------------------------ foes
  moveFoe(f, tx, tz, sp, dt) {
    let dx = tx - f.x, dz = tz - f.z; const d = Math.hypot(dx, dz); if (d < 0.05) { f.speed = 0; return d; }
    dx /= d; dz /= d;
    // slide around cover
    const o = blocked(this.L, f.x, f.z, f.x + dx * 1.5, f.z + dz * 1.5, f.r * 0.8);
    if (o && !f.ghosty) {
      const ox = o.x - f.x, oz = o.z - f.z, side = (ox * dz - oz * dx) > 0 ? -1 : 1;
      const nx = dx * 0.3 + dz * side, nz = dz * 0.3 - dx * side, l = Math.hypot(nx, nz); dx = nx / l; dz = nz / l;
    }
    const s = Math.min(sp, d / dt);
    f.x += dx * s * dt; f.z += dz * s * dt; f.speed = s; return d;
  }
  face(f, t, dt, k = 10) { f.yaw += wrap(Math.atan2(t.x - f.x, t.z - f.z) - f.yaw) * (1 - Math.exp(-k * dt)); }

  takeToken(f, k) {
    if (!T.on.tokens) return true;
    const lim = Math.max(1, (k === 'm' ? T.meleeTokens : T.rangedTokens) + this.diff.tokens - (this.p.hp < this.p.max * 0.3 ? 1 : 0));
    if (this.tokens[k] >= lim) return false;
    this.tokens[k]++; f.tok = k; return true;
  }

  stepFoe(f, dt) {
    f.stT += dt;
    if (f.st === 'dead') return;
    const p = this.p;
    f.x += f.kx * dt; f.z += f.kz * dt; const kd = Math.exp(-9 * dt); f.kx *= kd; f.kz *= kd;
    f.cd -= dt; if (f.guardDown > 0) f.guardDown -= dt; if (f.stunGuard > 0) f.stunGuard -= dt;
    if (f.puppet) { f.puppet(f, dt); return; }
    if (f.st === 'stun') { f.speed = 0; if (f.stT >= f.stunT) { this.setSt(f, f.guard && !this.combat ? 'patrol' : 'move'); f.cd = Math.max(f.cd, 0.5); f.hidden = false; } }
    else if (f.st === 'hurt') { f.speed = 0; if (f.stT > 0.28) this.setSt(f, 'move'); }
    else if (p.st === 'dead' || this.done) { f.speed = 0; if (f.st !== 'move' && !f.guard) { this.release(f); this.setSt(f, 'move'); } }
    else if (f.guard && !this.combat) this.stepGuard(f, dt);
    else if (f.boss) this.stepBoss(f, dt);
    else this.stepGrunt(f, dt);
    if (!f.kit?.static) {
      for (const o of this.foes) {
        if (o === f || o.st === 'dead' || o.id < f.id) continue;
        const d = dist(o, f), m = o.r + f.r;
        if (d < m && d > 1e-4) { const k = (m - d) / d * 0.5; f.x += (f.x - o.x) * k; f.z += (f.z - o.z) * k; if (!o.kit?.static) { o.x -= (f.x - o.x) * k; o.z -= (f.z - o.z) * k; } }
      }
      collide(this.L, f, f.r);
    }
  }

  wind(f, ms, move) { this.setSt(f, 'wind'); f.windT = sec(Math.max(T.foeWindMinMs * 0.8, ms * this.diff.wind)); f.move = move; this.emit('wind', { f, move }); }

  stepGrunt(f, dt) {
    const p = this.p, d = f.d, D = dist(f, p), ranged = d.kind === 'ranged' || d.kind === 'caster';
    switch (f.st) {
      case 'move': {
        this.face(f, p, dt);
        f.strafeT -= dt; if (f.strafeT <= 0) { f.strafeT = this.R.range(1.5, 3.5); f.strafe = -f.strafe; }
        const ax = (p.x - f.x) / (D || 1), az = (p.z - f.z) / (D || 1);
        const ready = f.cd <= 0 && (!T.on.grace || this.t - f.born > sec(T.firstShotGraceMs) * (ranged ? 1 : 0.5));
        if (ranged) {
          const want = d.range * 0.7, los = !blocked(this.L, f.x, f.z, p.x, p.z);
          if (d.melee && D < 2.4 && ready && this.takeToken(f, 'm')) return this.wind(f, 500, 'strike');
          if (D > d.range || !los) this.moveFoe(f, p.x, p.z, d.speed, dt);
          else if (D < want * 0.5) this.moveFoe(f, f.x - ax * 2, f.z - az * 2, d.speed * 0.7, dt);
          else this.moveFoe(f, f.x + az * f.strafe * 2, f.z - ax * f.strafe * 2, d.speed * 0.4, dt);
          if (ready && los && D < Math.min(d.range + 3, T.offscreenHoldM) && this.takeToken(f, 'r')) {
            if (d.kind === 'caster') { this.wind(f, d.wind, 'cast'); this.zone(p.x, p.z, 2.4, f.windT + 0.25, d.dmg, f); }
            else this.wind(f, d.wind, d.snipe ? 'snipe' : 'shoot');
          }
        } else {
          const reach = d.reach + f.r * 0.5;
          if (d.kind === 'charger' && ready && D > 4 && D < 9 && this.R.chance(dt * 1.5) && !blocked(this.L, f.x, f.z, p.x, p.z) && this.takeToken(f, 'm')) { f.lock = Math.atan2(ax, az); return this.wind(f, d.wind + 150, 'charge'); }
          if (D > reach) {
            if (f.cd > 0.5 && D < 4 && !f.tok) this.moveFoe(f, p.x - ax * 3.5 + az * f.strafe * 2, p.z - az * 3.5 - ax * f.strafe * 2, d.speed * 0.5, dt);
            else this.moveFoe(f, p.x, p.z, d.speed, dt);
          } else {
            f.speed = 0;
            if (ready && this.takeToken(f, 'm')) this.wind(f, d.wind, d.kind === 'heavy' ? 'slam' : 'strike');
            else if (!ready || this.tokens.m >= T.meleeTokens) this.moveFoe(f, f.x + az * f.strafe - ax * 0.5, f.z - ax * f.strafe - az * 0.5, 1.2, dt);
          }
        }
        break;
      }
      case 'wind':
        f.speed = 0;
        if (f.move === 'strike' && f.stT > f.windT * 0.6 && D > 1.2) this.moveFoe(f, p.x, p.z, 5, dt);
        if (f.stT < f.windT * (f.move === 'shoot' ? 0.95 : 0.7)) { this.face(f, p, dt, 12); f.lock = f.yaw; }
        if (f.stT >= f.windT) {
          this.setSt(f, 'act'); f.n = 0; f.yaw = f.lock ?? f.yaw;
          if (f.move === 'strike') { if (this.inArc(f, d.reach ? d.reach + 0.8 : 3, 1.3)) this.hurt(d.dmg * (d.melee ? 1.3 : 1), f, d.name); this.emit('foeSwing', { f }); }
          else if (f.move === 'slam') { const x = f.x + Math.sin(f.yaw) * 1.2, z = f.z + Math.cos(f.yaw) * 1.2; this.emit('slam', { x, z, r: d.reach + 0.6 }); if (Math.hypot(p.x - x, p.z - z) < d.reach + 0.6) this.hurt(d.dmg, f, d.name); }
          else if (f.move === 'snipe') this.snipe(f, d.dmg);
        }
        break;
      case 'act':
        if (f.move === 'shoot') {
          if (f.stT >= f.n * 0.16 && f.n < d.burst) { const lead = D / T.boltSpeedMps * 0.7; f.yaw = Math.atan2(p.x + p.vx * lead - f.x, p.z + p.vz * lead - f.z); this.bolt(f, f.yaw + this.R.range(-0.04, 0.04) + (f.shots === 0 && T.on.grace ? 0.12 * f.strafe : 0), d.dmg); f.n++; f.shots++; }
          if (f.n >= d.burst && f.stT > f.n * 0.16 + 0.2) this.recover(f);
        } else if (f.move === 'charge') {
          this.rush(f, 15, dt, d.dmg);
          if (f.stT > 0.5) this.recover(f);
        } else if (f.stT > 0.3) this.recover(f);
        break;
      case 'rec': f.speed = 0; if (f.stT > 0.45) this.setSt(f, 'move'); break;
    }
  }
  recover(f, t) { this.release(f); this.setSt(f, 'rec'); f.recT = t; f.cd = sec(f.d.cd) * T.foeCd * this.R.range(0.8, 1.3); f.struck = false; }
  inArc(f, reach, half) { const p = this.p; return dist(f, p) - p.r * 0.5 < reach + f.r * 0.5 && Math.abs(wrap(Math.atan2(p.x - f.x, p.z - f.z) - f.yaw)) < half; }
  rush(f, sp, dt, dmg) {
    f.x += Math.sin(f.yaw) * sp * dt; f.z += Math.cos(f.yaw) * sp * dt; f.speed = sp;
    if (!f.struck && dist(f, this.p) < f.r + 0.9) { f.struck = true; this.hurt(dmg, f, f.name || f.d.name); }
  }
  bolt(f, a, dmg, o = {}) {
    const sp = o.sp || T.boltSpeedMps;
    this.bolts.push({ x: f.x + Math.sin(a) * (f.r + 0.3), z: f.z + Math.cos(a) * (f.r + 0.3), vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, dmg, life: 2.2, src: f, kind: o.kind || 'bolt', home: o.home || 0, r: o.r || 0.25 });
    this.emit('foeShot', { f, kind: o.kind || 'bolt' });
  }
  snipe(f, dmg) {
    const dx = Math.sin(f.yaw), dz = Math.cos(f.yaw); let L = 30;
    for (let t = 1; t < 30; t += 0.5) if (blocked(this.L, f.x + dx * t, f.z + dz * t, f.x + dx * t, f.z + dz * t)) { L = t; break; }
    this.emit('beam', { x: f.x, z: f.z, tx: f.x + dx * L, tz: f.z + dz * L, w: 0.3, f });
    if (this.onLine(f, L, 0.5)) this.hurt(dmg, f, f.name || f.d.name);
  }
  onLine(f, L, w) {
    const p = this.p, dx = Math.sin(f.yaw), dz = Math.cos(f.yaw), t = (p.x - f.x) * dx + (p.z - f.z) * dz;
    return t > 0 && t < L && Math.abs((p.x - f.x) * dz - (p.z - f.z) * dx) < w + T.hurtRadiusM;
  }
  zone(x, z, r, delay, dmg, src, kind = 'blast') { const zn = { x, z, r, t: 0, delay, dmg, src, kind }; this.zones.push(zn); return zn; }

  stepBoss(f, dt) {
    const p = this.p, D = dist(f, p), fast = f.phase === 2 ? 0.8 : 1, M = MOVES[f.move];
    const dmgK = 0.75 + f.tier * 0.1;
    switch (f.st) {
      case 'move': {
        this.face(f, p, dt, 8);
        const caster = ['psyker', 'gunman', 'sniper', 'heavy', 'daemon', 'star'].includes(f.arch);
        const want = caster ? 7 : 2.6 + f.r;
        if (!f.kit.static) {
          if (D > want + 1) this.moveFoe(f, p.x, p.z, Math.max(3.6, f.d.speed) * (f.phase === 2 ? 1.15 : 1), dt);
          else { const ax = (p.x - f.x) / (D || 1), az = (p.z - f.z) / (D || 1); this.moveFoe(f, f.x + az * f.strafe * 2 - (D < want - 2 ? ax * 2 : 0), f.z - ax * f.strafe * 2 - (D < want - 2 ? az * 2 : 0), 1.8, dt); }
        } else f.speed = 0;
        if (f.cd <= 0) {
          const ok = f.kit.moves.filter(m => { const q = MOVES[m]; return (!q.near || D < q.near + f.r || (f.kit.static && m !== 'strike')) && (!q.far || D > q.far) && m !== f.last && !(m === 'summon' && this.live().length > 3); });
          let m = ok.length ? ok[(f.mi++) % ok.length] : null;
          if (!m && f.cd < -1.5) m = f.kit.moves.find(k => !MOVES[k].near) || 'charge';
          if (f.kit.static && m === 'slam') m = 'rain';
          if (m) {
            f.last = m; f.struck = false; this.wind(f, MOVES[m].wind * fast, m); f.lock = f.yaw;
            if (m === 'rain') for (let i = 0; i < MOVES.rain.n + (f.phase - 1) * 2; i++) {
              const a = this.R.range(0, 6.28), r = i ? this.R.range(2, 6) : 0;
              this.zone(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, MOVES.rain.radius, sec(MOVES.rain.delay) + i * 0.12, MOVES.rain.dmg * dmgK, f, f.arch === 'titan' ? 'shell' : 'warp');
            }
            if (m === 'grenade') this.zone(p.x, p.z, MOVES.grenade.radius, sec(MOVES.grenade.delay) + 0.3, MOVES.grenade.dmg * dmgK, f, 'shell');
          }
        }
        break;
      }
      case 'wind':
        f.speed = 0;
        if (f.move === 'strike' && f.stT > f.windT * 0.6 && D > 1.2) this.moveFoe(f, p.x, p.z, 5, dt);
        if (f.stT < f.windT * (f.move === 'beam' || f.move === 'snipe' ? 0.65 : 0.75)) { this.face(f, p, dt, 10); f.lock = f.yaw; }
        if (f.move === 'blink' && f.stT > f.windT * 0.5) f.hidden = true;
        if (f.stT >= f.windT) {
          this.setSt(f, 'act'); f.n = 0; f.yaw = f.lock;
          const dmg = M.dmg * dmgK;
          switch (f.move) {
            case 'strike': case 'combo': this.bossHit(f, M, dmg); f.n = 1; break;
            case 'slam': case 'nova': {
              const r = M.radius + (f.phase - 1); this.emit(f.move, { x: f.x, z: f.z, r, f });
              if (D < r) this.hurt(dmg, f, f.name); break;
            }
            case 'fan': for (let i = 0; i < M.n; i++) this.bolt(f, f.yaw + (i - (M.n - 1) / 2) * 0.16, dmg); break;
            case 'orbs': for (let i = 0; i < M.n + f.phase - 1; i++) this.bolt(f, f.yaw + (i - 1) * 0.7, dmg, { sp: 8, home: 1.6, kind: 'orb', r: 0.45 }); break;
            case 'snipe': this.snipe(f, dmg); break;
            case 'beam': {
              this.emit('beam', { x: f.x, z: f.z, tx: f.x + Math.sin(f.yaw) * M.len, tz: f.z + Math.cos(f.yaw) * M.len, w: M.width, f });
              if (this.onLine(f, M.len, M.width * 0.6)) this.hurt(dmg, f, f.name); break;
            }
            case 'blink': {
              const a = p.yaw + this.R.range(1.8, 4.4); f.x = p.x + Math.sin(a) * 4; f.z = p.z + Math.cos(a) * 4; collide(this.L, f, f.r); f.hidden = false;
              f.yaw = Math.atan2(p.x - f.x, p.z - f.z); this.emit('blink', { f }); break;
            }
            case 'summon': for (let i = 0; i < 2; i++) { const s = this.spawn(f.arch === 'relic' ? 'ghost' : 'spawn', f.x + (i ? 3 : -3), f.z + 1, { summoned: true }); this.emit('spawned', { f: s }); } break;
          }
        }
        break;
      case 'act': {
        const dmg = M.dmg * dmgK; let end = 0.35;
        if (f.move === 'charge') { this.rush(f, 18, dt, dmg); end = M.len / 18; }
        else if (f.move === 'volley') { end = M.n * 0.13 + 0.2; if (f.n < M.n && f.stT >= f.n * 0.13) { const lead = D / T.boltSpeedMps * 0.6; f.yaw = Math.atan2(p.x + p.vx * lead - f.x, p.z + p.vz * lead - f.z); this.bolt(f, f.yaw + this.R.range(-0.06, 0.06), dmg); f.n++; } }
        else if (f.move === 'combo') { end = M.hits * 0.38; if (f.n < M.hits && f.stT >= f.n * 0.38) { f.yaw = Math.atan2(p.x - f.x, p.z - f.z); this.bossHit(f, M, dmg); f.n++; } }
        else if (f.move === 'beam') end = 0.5;
        if (f.stT >= end) { this.setSt(f, 'rec'); f.recT = sec(M.rec) * fast; f.speed = 0; }
        break;
      }
      case 'rec': f.speed = 0; if (f.stT >= f.recT) { this.setSt(f, 'move'); f.cd = (f.last === 'blink' ? 0.1 : this.R.range(0.2, 0.7)) * fast; if (this.R.chance(0.4)) f.strafe = -f.strafe; } break;
    }
  }
  bossHit(f, M, dmg) {
    f.kx = Math.sin(f.yaw) * 7; f.kz = Math.cos(f.yaw) * 7; f.swing = (f.swing || 0) + 1;
    this.emit('foeSwing', { f });
    if (this.inArc(f, M.reach, 1.3)) this.hurt(dmg, f, f.name);
  }

  stepBolts(dt) {
    const p = this.p;
    for (const b of this.bolts) {
      if (b.dead) continue;
      b.life -= dt; if (b.life <= 0) { b.dead = true; continue; }
      if (b.home && !b.own) {
        const sp = Math.hypot(b.vx, b.vz), a = Math.atan2(b.vx, b.vz), want = Math.atan2(p.x - b.x, p.z - b.z), na = a + clamp(wrap(want - a), -b.home * dt, b.home * dt);
        b.vx = Math.sin(na) * sp; b.vz = Math.cos(na) * sp; if (b.life < 0.8) b.home = 0;
      }
      b.x += b.vx * dt; b.z += b.vz * dt;
      if (blocked(this.L, b.x, b.z, b.x, b.z) || Math.abs(b.x) > this.L.hw + 2 || b.z < this.L.z0 - 2 || b.z > this.L.z1 + 2) { b.dead = true; this.emit('spark', { x: b.x, z: b.z }); continue; }
      if (b.own) { for (const f of this.foes) if (f.st !== 'dead' && dist(f, b) < f.r + b.r + 0.2) { this.damage(f, b.dmg, 'shot', 2, b); b.dead = true; break; } }
      else if (dist(b, p) < b.r + T.hurtRadiusM + (p.st === 'dodge' ? 0.5 : 0)) {
        if (p.st === 'strike' && p.stT < sec(T.deflectWindowMs)) { this.deflect(); continue; }
        if (this.hurt(b.dmg, b.src, b.src?.name || b.src?.d.name)) b.dead = true;
      }
    }
    this.bolts = this.bolts.filter(b => !b.dead);
  }
  stepZones(dt) {
    for (const z of this.zones) {
      z.t += dt;
      if (z.src && z.src.st === 'stun' && !z.src.boss && z.kind === 'blast') { z.dead = true; continue; }
      if (z.t >= z.delay) {
        z.dead = true; this.emit('blast', { x: z.x, z: z.z, r: z.r, kind: z.kind });
        if (dist(z, this.p) < z.r) { if (this.hurt(z.dmg, z, z.cause || z.src?.name || z.src?.d?.name || 'Caught in the blast') && this.kind === 'run') this.gap -= 0.2; }
      }
    }
    this.zones = this.zones.filter(z => !z.dead);
  }

  stepAlly(a, dt) {
    const p = this.p; a.stT += dt; a.cd -= dt;
    if (a.summon) { a.summon -= dt; if (a.summon <= 0) { a.gone = true; this.emit('unsummon', { a }); return; } }
    if (a.remote) return;
    if (a.st !== 'move' && a.stT > 0.4) this.setSt(a, 'move');
    let tgt = null, td = 1e9;
    if (!a.passive && this.combat) for (const f of this.foes) { if (f.st === 'dead' || f.hidden) continue; const d = dist(f, a); if (d < td) { td = d; tgt = f; } }
    const side = a.slot % 2 ? 1 : -1, rank = 1 + (a.slot >> 1);
    let gx = p.x + side * (1.8 + rank * 0.6), gz = p.z + 1.5 + rank * 0.5;
    if (tgt) { gx = tgt.x + side * 5; gz = tgt.z + 4; if (a.summon || a.name === 'Cherubael') { gx = tgt.x + side * 1.5; gz = tgt.z + 1; } }
    const gd = Math.hypot(gx - a.x, gz - a.z);
    if (gd > (tgt ? 2 : 1.5) || (a.moving && gd > 0.6)) { a.moving = true; this.moveFoe(a, gx, gz, clamp(gd * 1.8, 1.5, this.kind === 'run' ? 9 : 7), dt); if (!tgt) a.yaw = Math.atan2(gx - a.x, gz - a.z); }
    else { a.moving = false; a.speed = 0; if (!tgt) this.face(a, p, dt, 3); }
    collide(this.L, a, a.r);
    if (tgt) {
      this.face(a, tgt, dt);
      if (a.cd <= 0 && td < 18) {
        const daemon = a.name === 'Cherubael';
        a.cd = sec(T.allyCooldownMs) * this.R.range(0.8, 1.3) * (daemon ? 0.6 : 1);
        this.setSt(a, 'shoot');
        this.emit('allyShot', { a, f: tgt, daemon });
        let n = T.allyDmg * (daemon ? 4 : this.S.ally) * (tgt.boss ? 0.6 : 1);
        if (tgt.warded && this.mode === 'unleash') return;
        this.damage(tgt, n, 'ally', 0.5, a);
      }
    }
  }

  stepWaves(dt) {
    if (this.surviveT !== undefined) {
      this.surviveT -= dt;
      if (this.bossPending) this.spawnBoss();
      if (this.surviveT <= 0) { for (const f of this.foes) if (f.st !== 'dead') { this.release(f); if (f.boss) { f.gone = true; this.setSt(f, 'gone'); } else this.setSt(f, 'dead'); } this.zones = []; this.bolts = []; this.foes = this.foes.filter(f => !f.gone); this.emit('survived'); return this.win(); }
    }
    if (this.external) return;
    const alive = this.live().filter(f => !f.boss).length;
    if (alive > (this.wave >= 0 && this.waves[this.wave]?.length > 4 ? 1 : 0)) return;
    if (this.wave < this.waves.length - 1) {
      this.waveT -= dt; if (this.waveT > 0) return;
      this.wave++; this.waveT = sec(T.waveGapMs);
      const w = this.waves[this.wave], sp = this.R.shuffle(this.L.spawns);
      w.forEach((k, i) => { const s = sp[i % sp.length]; const f = this.spawn(k, s.x + this.R.range(-1, 1), s.z + this.R.range(-1, 1)); this.emit('spawned', { f }); });
      this.emit('wave', { i: this.wave, n: this.waves.length });
      if (this.bossPending && this.wave === this.waves.length - 1) this.spawnBoss();
      return;
    }
    if (this.bossPending) { this.waveT -= dt; if (this.waveT <= 0) this.spawnBoss(); return; }
    if (this.surviveT !== undefined) {
      if (this.waves.length && !this.quick) { this.waveT -= dt; if (this.waveT <= -3) { this.wave = -1; this.waveT = 0; } }
      return;
    }
    if (!this.live().length) { this.endT = (this.endT ?? (this.boss?.arch === 'titan' && !this.quick ? sec(T.titanFallMs) : 1.0)) - dt; if (this.endT <= 0) this.win(); }
  }

  // ------------------------------------------------------------ other modes
  stepSearch(dt) {
    this.idle += dt;
    if (this.idle > T.hintAfterSec) { this.idle = 0; this.hint = true; if (this.cluesLeft) this.emit('hint', { text: 'Evidence is marked for you now. Follow the markers.' }); }
    if (!this.cluesLeft && !this.searchClear) {
      this.searchClear = true; this.emit('searchClear', { extra: this.clues.filter(c => !c.got).length });
    }
    if (this.searchClear && this.clues.every(c => c.got) && !this.holdSearch) this.win();
  }

  canSee(f) {
    const p = this.p, d = dist(f, p);
    if (f.st === 'stun' || f.st === 'dead') return 0;
    const range = T.sightRangeGuardM * (p.speed > 3.5 ? 1.15 : 0.85);
    if (d > range) return 0;
    const a = Math.abs(wrap(Math.atan2(p.x - f.x, p.z - f.z) - f.yaw));
    if (a > T.sightConeDeg * Math.PI / 360 && d > 1.6) return 0;
    if (blocked(this.L, f.x, f.z, p.x, p.z, -0.2)) return 0;
    return 1.6 - d / range;
  }
  stepGuard(f, dt) {
    const see = this.canSee(f); f.sees = see;
    if (see > 0 && this.alarm > 0.25) { f.speed = 0; this.face(f, this.p, dt, 4); return; }
    if (f.wait > 0) { f.wait -= dt; f.speed = 0; f.yaw += Math.sin(this.t * 1.5 + f.id) * dt * 0.8; return; }
    const tx = f.leg ? f.bx : f.ax, tz = f.leg ? f.bz : f.az;
    this.face(f, { x: tx, z: tz }, dt, 5);
    if (this.moveFoe(f, tx, tz, 1.7, dt) < 0.3) { f.leg ^= 1; f.wait = 1.8; }
  }
  stepSneak(dt) {
    const p = this.p;
    if (!this.combat) {
      let s = 0; for (const f of this.foes) s = Math.max(s, f.sees || 0);
      this.alarm = clamp(this.alarm + (s > 0 ? s * T.detectPerSec * (this.diff.dmg < 1 ? 0.6 : 1) : -T.detectDecayPerSec) * dt, 0, 1);
      if (this.alarm >= 1) {
        this.combat = true; this.spotted = true; this.emit('alarm');
        for (const f of this.foes) if (f.st !== 'dead') { f.guard = false; this.setSt(f, 'move'); f.cd = 1; f.born = this.t; }
      }
    } else if (!this.live().length) return this.win();
    if (dist(p, this.L.exit) < 2.5) { if (!this.spotted) this.addScore(300, 'ghost'); this.win(); }
  }

  stepRun(dt) {
    const p = this.p, q = this.quarry, flee = this.mode === 'flee';
    this.hazT -= dt;
    if (this.hazT <= 0 && !this.quick) {
      this.hazT = this.R.range(0.9, 1.5) * (this.diff.dmg < 1 ? 1.5 : 1);
      const lead = p.z - this.R.range(4, 9), x = clamp(p.x + this.R.range(-2.5, 2.5), -this.L.hw + 1, this.L.hw - 1);
      const z = this.zone(x, lead, 2.3, 1.15, T.runHazardDmg, null, 'debris'); z.cause = flee ? 'Caught in the collapse' : 'Struck by falling debris';
      if (flee && this.R.chance(0.4)) { const z2 = this.zone(clamp(-x, -this.L.hw + 1, this.L.hw - 1), lead - 3, 2, 1.3, T.runHazardDmg, null, 'shell'); z2.cause = 'Cut down while fleeing'; }
    }
    // pressure: keep moving or lose ground
    const prog = clamp(-p.vz / T.runSpeedMps, 0, 1.2);
    if (!this.quick && this.t > 2) this.gap = clamp(this.gap + (prog - 0.55) * 0.12 * dt + (prog > 0.8 ? 0.03 * dt : 0), -1, 0.6);
    const off = 4 + (this.gap + 1) * 9;
    q.z += ((flee ? p.z + off : p.z - off - 2) - q.z) * (1 - Math.exp(-3 * dt));
    q.x += (Math.sin(q.z * 0.08) * this.L.hw * 0.4 - q.x) * (1 - Math.exp(-2 * dt)); q.speed = 6;
    if (this.gap <= -1) { p.inv = 0; this.god = false; p.hp = 0; this.setSt(p, 'dead'); this.cause = flee ? 'Overtaken' : 'Your quarry escaped'; this.failT = 1.2; this.emit('died', { cause: this.cause }); return; }
    if (p.z < this.L.exit.z + 2) this.win();
  }
  get progress() { return this.L.exit ? clamp((this.L.start.z - this.p.z) / (this.L.start.z - this.L.exit.z), 0, 1) : 0; }
}
