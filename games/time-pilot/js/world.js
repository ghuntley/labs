// Authoritative sky: enemies, ordnance, parachutists, the mothership and the
// march through the eras. Runs in the browser for solo play and on the hub
// for a live squadron. Pilots own their own movement and collisions.
import { T, F, TAU, clamp, wrapAngle, turnToward, ease, rng } from './tuning.js';
import { SHOTS, SHOT, KIND, eraOf, loopOf, specOf } from './eras.js';

export const PHASES = ['intro', 'wave', 'warning', 'boss', 'clear', 'warp'];
export const EVENTS = ['kill', 'squadron', 'rescue', 'save', 'bossDown', 'phase', 'pop', 'charge', 'fire', 'burst', 'enrage', 'revive'];
export const EV = Object.fromEntries(EVENTS.map((e, i) => [e, i]));
export const BOSS_ID = 0;
export const ATTACKS = ['', 'bombRain', 'fan', 'aimed', 'launch', 'flak', 'ring', 'missiles', 'rockets', 'spiral', 'orbs'];

// Distance from a point to a capsule-shaped hull.
export function hullDist(e, x, y) {
  const half = e.len ? Math.max(0, e.len - e.r) : 0;
  let dx = x - e.x, dy = y - e.y;
  if (half) {
    const c = Math.cos(e.a), s = Math.sin(e.a);
    const along = clamp(dx * c + dy * s, -half, half);
    dx -= c * along; dy -= s * along;
  }
  return Math.hypot(dx, dy) - e.r;
}

export function stepShot(s, dt, target) {
  const def = SHOTS[s.k];
  s.t += dt;
  if (def.gravity) s.vy = Math.min(def.maxFall, s.vy + def.gravity * dt);
  if (def.homing) {
    let sp = Math.hypot(s.vx, s.vy);
    let a = Math.atan2(s.vy, s.vx);
    if (target && s.t > 0.25) a = turnToward(a, Math.atan2(target.y - s.y, target.x - s.x), def.homing * dt);
    sp = Math.min(def.maxSpeed, sp + def.accel * dt);
    s.vx = Math.cos(a) * sp; s.vy = Math.sin(a) * sp;
  }
  s.x += s.vx * dt; s.y += s.vy * dt;
}

export class World {
  constructor({ seed = 1, stage = 0, coop = false, quota = 0, kills = 0 } = {}) {
    this.rand = rng(seed);
    this.coop = coop;
    this.fixedQuota = quota;
    this.time = 0;
    this.nextId = 1;
    this.pilots = new Map();
    this.enemies = [];
    this.shots = [];
    this.chutes = [];
    this.squads = new Map();
    this.boss = null;
    this.events = [];
    this.evSeq = 0;
    this.anchor = { x: 0, y: 0 };
    this.stage = stage;
    this.enterStage(stage, kills);
  }

  // ---- pilots -------------------------------------------------------------
  addPilot(id, x = this.anchor.x, y = this.anchor.y) {
    const p = { id, x, y, a: 0, vx: 0, vy: 0, alive: true, out: false, score: 0, kills: 0, rescues: 0,
      chain: 0, saves: 0, revived: false, bosses: 0 };
    if (!this.pilots.size) { this.anchor.x = x; this.anchor.y = y; }
    this.pilots.set(id, p);
    this.rescale();
    return p;
  }
  removePilot(id) {
    this.pilots.delete(id);
    this.chutes = this.chutes.filter(c => c.owner !== id);
    this.rescale();
  }
  get crew() { return Math.max(1, this.pilots.size); }
  living() {
    const out = [];
    for (const p of this.pilots.values()) if (p.alive) out.push(p);
    return out;
  }
  nearest(x, y) {
    let best = null, bd = Infinity;
    for (const p of this.pilots.values()) {
      if (!p.alive) continue;
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }
  anyPilot() {
    const l = this.living();
    return l.length ? l[Math.floor(this.rand() * l.length)] : null;
  }
  rescale() {
    const extra = this.crew - 1;
    const base = this.fixedQuota || eraOf(this.stage).quota;
    const q = Math.round(base * (this.fixedQuota ? 1 : 1 + extra * T.coopQuotaPerPilot));
    // Never shrink below what has been done, and keep the same fraction.
    if (this.quota && this.phase === 'wave' && q !== this.quota) {
      this.kills = Math.min(q - 1, Math.round((this.kills / this.quota) * q));
    }
    this.quota = q;
    if (this.boss && this.boss.hp > 0) {
      const max = this.bossMax();
      this.boss.hp = Math.max(1, Math.round((this.boss.hp / this.boss.max) * max));
      this.boss.max = max;
    }
  }
  bossMax() {
    const loop = Math.min(loopOf(this.stage), T.maxLoopScale);
    return Math.round(eraOf(this.stage).boss.hp * (1 + (this.crew - 1) * T.coopBossPerPilot) * (1 + loop * 0.25) *
      (this.fixedQuota ? 0.25 : 1));
  }

  // ---- events -------------------------------------------------------------
  emit(type, x = 0, y = 0, by = 0, v = 0, k = 0) {
    const e = { n: ++this.evSeq, type, x, y, by, v, k };
    this.events.push(e);
    if (this.events.length > 64) this.events.shift();
    return e;
  }
  award(id, pts) {
    const p = this.pilots.get(id);
    if (p) p.score = Math.min(T.maxScore, p.score + pts);
  }

  // ---- stages -------------------------------------------------------------
  setPhase(phase) {
    this.phase = phase;
    this.phaseT = 0;
    this.emit('phase', 0, 0, 0, this.stage, PHASES.indexOf(phase));
  }
  enterStage(stage, kills = 0) {
    this.stage = stage;
    this.enemies = []; this.shots = []; this.squads.clear(); this.boss = null;
    this.chutes = this.chutes.filter(c => c.owner);
    this.kills = kills;
    this.quota = 0;
    this.phase = 'intro';
    this.rescale();
    this.kills = Math.min(this.kills, this.quota - 1);
    this.spawnT = 0.2;
    this.squadT = this.fixedQuota ? 2 : T.firstSquadronSec;
    this.heavyT = T.heavyEverySec * 0.6;
    this.aceT = 12;
    this.rescueT = this.fixedQuota ? 1.5 : T.firstRescueSec;
    this.rockT = 1;
    this.spawned = 0;
    for (const p of this.pilots.values()) { p.chain = 0; p.revived = false; }
    this.setPhase('intro');
  }
  get scale() { return Math.min(loopOf(this.stage), T.maxLoopScale); }

  // ---- spawning -----------------------------------------------------------
  id() { this.nextId = (this.nextId % 9999) + 1; return this.nextId; }

  spawnPoint(p, spread = 1.3, radius = T.spawnRadius) {
    const a = p.a + this.rand.range(-spread, spread);
    return { x: p.x + Math.cos(a) * radius, y: p.y + Math.sin(a) * radius, a };
  }

  spawn(kind, x, y, a, extra = {}) {
    if (this.enemies.length >= T.maxEnemies) return null;
    const spec = specOf(this.stage, kind);
    const sp = spec.speed * (1 + this.scale * T.loopSpeedup);
    const hp = spec.hp + (spec.hp > 1 ? Math.round(spec.hp * 0.25 * this.scale) : 0);
    const e = { id: this.id(), k: kind, x, y, a, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, sp, hp, max: hp,
      r: spec.r, len: spec.len || 0, t: 0, seen: 0, cd: this.rand.range(0.6, 2.2), dropCd: this.rand.range(1, 3),
      wind: 0, burst: 0, burstT: 0, mode: 0, modeT: this.rand.range(2.5, 4.5), side: this.rand.sign(),
      tx: x, ty: y, squad: 0, slot: 0, target: 0, face: Math.cos(a) < 0 ? -1 : 1, ...extra };
    if (spec.move === 'cruise') { e.a = e.face > 0 ? 0 : Math.PI; }
    if (spec.move === 'hover' || spec.move === 'dart') e.a = e.face > 0 ? 0 : Math.PI;
    this.enemies.push(e);
    return e;
  }

  spawnFighter(kind = KIND.fighter) {
    const p = this.anyPilot();
    if (!p) return;
    // The opening enemies arrive head-on so the first shots land.
    const opening = this.spawned < 3 && this.stage === 0;
    const pt = this.spawnPoint(p, opening ? 0.3 : this.rand() < 0.7 ? 1.4 : Math.PI);
    const a = Math.atan2(p.y - pt.y, p.x - pt.x) + this.rand.range(-0.3, 0.3);
    this.spawned++;
    // Most passes are aimed to slip past rather than ram.
    const slip = opening ? 70 : this.rand() < 0.75 - this.scale * 0.1 ? this.rand.range(45, 90) : 0;
    return this.spawn(kind, pt.x, pt.y, a, { target: p.id, slip, cd: opening ? 3 : this.rand.range(0.6, 2.2) });
  }

  spawnHeavy() {
    const p = this.anyPilot();
    if (!p) return;
    const dir = Math.cos(p.a) >= 0 ? -1 : 1; // come toward the pilot
    const x = p.x - dir * T.spawnRadius * 1.1;
    const y = p.y + this.rand.range(-220, 160);
    return this.spawn(KIND.heavy, x, y, dir > 0 ? 0 : Math.PI, { target: p.id, face: dir });
  }

  spawnSquad(at) {
    const p = this.anyPilot();
    if (!p || this.enemies.length + T.squadronSize > T.maxEnemies) return;
    const era = eraOf(this.stage);
    const pt = at || this.spawnPoint(p, 1.0, T.spawnRadius);
    const a = Math.atan2(p.y - pt.y, p.x - pt.x) + (at ? 0 : this.rand.sign() * this.rand.range(0.12, 0.35));
    const id = this.id();
    const sq = { id, x: pt.x, y: pt.y, a, turn: this.rand.sign() * this.rand.range(0.15, 0.4), t: 0,
      sp: Math.min(230, era.fighter.speed * 0.95) * (1 + this.scale * T.loopSpeedup),
      left: T.squadronSize, lost: false, shape: era.formation, by: new Set() };
    this.squads.set(id, sq);
    for (let i = 0; i < T.squadronSize; i++) {
      const e = this.spawn(KIND.wing, pt.x, pt.y, a, { squad: id, slot: i, target: p.id, cd: 1.5 + i * 0.7 });
      this.placeWing(e, sq);
    }
    return sq;
  }
  placeWing(e, sq) {
    const i = e.slot, n = Math.ceil(i / 2), s = i % 2 ? 1 : -1;
    let f = 0, l = 0;
    switch (sq.shape) {
      case 'vee': f = -n * 44; l = s * n * 40; break;
      case 'echelon': f = -i * 40; l = (i - 2) * 34; break;
      case 'line': f = -i * 58; l = Math.sin(sq.t * 2 - i * 0.7) * 30; break;
      case 'ring': {
        const ang = sq.t * 1.6 + (i / T.squadronSize) * TAU;
        f = Math.cos(ang) * 62; l = Math.sin(ang) * 62; break;
      }
    }
    const c = Math.cos(sq.a), sn = Math.sin(sq.a);
    e.x = sq.x + c * f - sn * l;
    e.y = sq.y + sn * f + c * l;
    e.vx = c * sq.sp; e.vy = sn * sq.sp;
    const move = eraOf(this.stage).fighter.move;
    e.face = c < 0 ? -1 : 1;
    e.a = move === 'hover' || move === 'dart' ? (e.face > 0 ? 0 : Math.PI) : sq.a;
  }

  spawnChute(owner = 0, x, y) {
    if (x === undefined) {
      const p = this.anyPilot();
      if (!p) return;
      const first = this.stage === 0 && !this.taughtRescue;
      this.taughtRescue = true;
      const pt = this.spawnPoint(p, first ? 0.15 : 0.9, first ? 430 : 480);
      x = pt.x; y = pt.y - 40;
    }
    const c = { id: this.id(), x, y, t: 0, owner, ph: this.rand() * TAU };
    this.chutes.push(c);
    return c;
  }

  spawnBoss() {
    const def = eraOf(this.stage).boss;
    const c = this.center();
    const p = this.living()[0];
    const dir = p && Math.cos(p.a) < 0 ? 1 : -1;
    const max = this.bossMax();
    this.boss = { id: BOSS_ID, x: c.x - dir * 760, y: c.y - 120, a: dir > 0 ? 0 : Math.PI, face: dir, vx: 0, vy: 0,
      hp: max, max, r: def.r, len: def.len, t: 0, cd: 2.2, wind: 0, atk: 0, idx: 0, emitLeft: 0, emitT: 0,
      spin: 0, enraged: false, dmg: new Map(), turnT: 0, side: 1 };
    this.rescueT = T.rescueEverySec;
    this.setPhase('boss');
  }

  center() {
    if (this.coop) return this.anchor;
    const p = this.pilots.values().next().value;
    return p || this.anchor;
  }

  // ---- pilot actions ------------------------------------------------------
  // Returns true when the hit counted.
  hit(by, id, dmg = 1) {
    const p = this.pilots.get(by);
    if (!p || dmg <= 0) return false;
    if (id === BOSS_ID) return this.hitBoss(p, dmg);
    const i = this.enemies.findIndex(e => e.id === id);
    if (i < 0) return false;
    const e = this.enemies[i];
    e.hp -= dmg;
    if (e.hp > 0) return true;
    this.enemies.splice(i, 1);
    const spec = specOf(this.stage, e.k);
    const pts = e.k === KIND.heavy ? T.ptsHeavy : e.k === KIND.rock ? T.ptsRock : spec.pts || T.ptsFighter;
    this.award(by, pts);
    this.emit('kill', e.x, e.y, by, pts, e.k);
    if (e.k !== KIND.rock) {
      p.kills++;
      if (this.phase === 'wave') {
        this.kills = Math.min(this.quota, this.kills + (e.k === KIND.heavy ? 3 : 1));
        if (this.kills >= this.quota) this.startWarning();
      }
    }
    if (e.squad) {
      const sq = this.squads.get(e.squad);
      if (sq) {
        sq.left--; sq.by.add(by);
        if (sq.left === 0) {
          this.squads.delete(sq.id);
          if (!sq.lost) {
            for (const who of sq.by) this.award(who, T.ptsSquadron);
            this.emit('squadron', e.x, e.y, by, T.ptsSquadron, sq.by.size);
          }
        }
      }
    }
    return true;
  }

  hitBoss(p, dmg) {
    const b = this.boss;
    if (!b || this.phase !== 'boss' || b.hp <= 0) return false;
    dmg = Math.min(dmg, b.hp);
    b.hp -= dmg;
    b.dmg.set(p.id, (b.dmg.get(p.id) || 0) + dmg);
    if (!b.enraged && b.hp <= b.max / 2 && b.hp > 0) {
      b.enraged = true;
      this.emit('enrage', b.x, b.y);
    }
    if (b.hp > 0) return true;
    // Everyone who fought the mothership shares the bounty.
    for (const [who] of b.dmg) {
      this.award(who, T.ptsBoss);
      const q = this.pilots.get(who);
      if (q) q.bosses++;
    }
    this.emit('bossDown', b.x, b.y, p.id, T.ptsBoss);
    for (const e of this.enemies) this.emit('pop', e.x, e.y, 0, 0, e.k);
    this.enemies = []; this.shots = []; this.squads.clear();
    this.setPhase('clear');
    return true;
  }

  startWarning() {
    for (const e of this.enemies) { e.flee = true; e.wind = 0; e.burst = 0; }
    this.squads.clear();
    for (const e of this.enemies) e.squad = 0;
    this.setPhase('warning');
  }

  popShot(by, id) {
    const i = this.shots.findIndex(s => s.id === id);
    if (i < 0) return false;
    const s = this.shots[i];
    if (!SHOTS[s.k].shootable) return false;
    this.shots.splice(i, 1);
    const pts = SHOTS[s.k].pts ?? T.ptsOrdnance;
    this.award(by, pts);
    this.emit('pop', s.x, s.y, by, pts, 10 + s.k);
    return true;
  }

  rescue(by, id) {
    const p = this.pilots.get(by);
    const i = this.chutes.findIndex(c => c.id === id);
    if (!p || i < 0) return false;
    const c = this.chutes[i];
    if (c.owner) {
      if (c.owner === by) return false;
      const o = this.pilots.get(c.owner);
      this.chutes.splice(i, 1);
      if (!o) return false;
      if (o.out) o.revived = true;
      o.saves++;
      this.award(by, T.ptsWingSave);
      this.emit('save', c.x, c.y, by, T.ptsWingSave, c.owner);
      return true;
    }
    this.chutes.splice(i, 1);
    p.chain++; p.rescues++;
    const pts = Math.min(T.ptsRescueMax, p.chain * T.ptsRescueStep);
    this.award(by, pts);
    this.emit('rescue', c.x, c.y, by, pts, p.chain);
    return true;
  }

  // A pilot lost a plane. `out` means it was their last.
  down(id, out = false) {
    const p = this.pilots.get(id);
    if (!p || !p.alive) return;
    p.alive = false; p.out = out; p.chain = 0;
    this.chutes = this.chutes.filter(c => c.owner !== id);
    if (this.coop) {
      if (!out || !p.revived) this.spawnChute(id, p.x, p.y);
    } else {
      this.shots = [];
    }
  }
  up(id) {
    const p = this.pilots.get(id);
    if (!p) return;
    p.alive = true; p.out = false;
    this.chutes = this.chutes.filter(c => c.owner !== id);
    if (!this.coop) {
      this.shots = [];
      for (const e of this.enemies) {
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < T.clearRadiusOnRespawn) {
          const a = Math.atan2(e.y - p.y, e.x - p.x);
          if (e.squad) { const sq = this.squads.get(e.squad); if (sq) { sq.x += Math.cos(a) * 300; sq.y += Math.sin(a) * 300; } }
          else { e.x = p.x + Math.cos(a) * T.clearRadiusOnRespawn * 1.4; e.y = p.y + Math.sin(a) * T.clearRadiusOnRespawn * 1.4; }
        }
        e.cd = Math.max(e.cd, 1.5); e.wind = 0; e.burst = 0;
      }
      if (this.boss && hullDist(this.boss, p.x, p.y) < 160) { this.boss.y = p.y - 260; this.boss.cd = 2; this.boss.wind = 0; this.boss.emitLeft = 0; }
    }
  }

  // ---- simulation ---------------------------------------------------------
  step(dt) {
    this.time += dt;
    this.phaseT += dt;
    const live = this.living();
    if (this.coop && live.length) {
      let cx = 0, cy = 0, vx = 0, vy = 0;
      for (const p of live) { cx += p.x; cy += p.y; vx += p.vx; vy += p.vy; }
      const n = live.length;
      // Carry the anchor with the group's shared motion, then recentre gently.
      this.anchor.x += (vx / n) * dt;
      this.anchor.y += (vy / n) * dt;
      const k = ease(T.anchorFollowPerSec, dt);
      this.anchor.x += (cx / n - this.anchor.x) * k;
      this.anchor.y += (cy / n - this.anchor.y) * k;
    } else if (!this.coop) {
      const c = this.center();
      this.anchor.x = c.x; this.anchor.y = c.y;
    }

    switch (this.phase) {
      case 'intro':
        if (this.phaseT >= (this.fixedQuota ? 0.6 : T.introSec)) this.setPhase('wave');
        break;
      case 'wave':
        if (live.length) this.direct(dt);
        break;
      case 'warning':
        if (this.phaseT >= T.warningSec) { this.enemies = []; this.spawnBoss(); }
        break;
      case 'boss':
        this.stepBoss(dt);
        if (live.length) {
          this.rescueT -= dt;
          if (this.rescueT <= 0) { this.rescueT = T.rescueEverySec * 1.5; this.spawnChute(); }
        }
        break;
      case 'clear':
        if (this.boss) { this.boss.t += dt; this.boss.x += this.boss.vx * dt * 0.5; this.boss.y += 30 * dt; }
        if (this.phaseT >= T.clearSec) { this.boss = null; this.chutes = this.chutes.filter(c => c.owner); this.setPhase('warp'); }
        break;
      case 'warp':
        if (this.phaseT >= T.warpSec) {
          for (const p of this.pilots.values()) if (p.out) { p.saves++; this.emit('revive', p.x, p.y, p.id); }
          this.chutes = [];
          this.enterStage(this.stage + 1);
        }
        break;
    }
    this.stepSquads(dt);
    this.stepEnemies(dt);
    this.stepShots(dt);
    this.stepChutes(dt);
  }

  direct(dt) {
    const era = eraOf(this.stage);
    const extra = this.crew - 1;
    const cap = Math.min(14, Math.round((era.maxActive + this.scale) * (1 + extra * T.coopSpawnPerPilot)));
    let active = 0;
    for (const e of this.enemies) if (e.k === KIND.fighter || e.k === KIND.ace) active++;
    const progress = this.kills / this.quota;
    // Ramp within the era: a gentle opening, full pressure by the midpoint.
    const want = Math.max(3, Math.round(cap * (0.7 + 0.3 * Math.min(1, progress * 2))));
    this.spawnT -= dt;
    if (this.spawnT <= 0 && active < want) {
      if (extra && active < want / 2) this.spawnFighter();
      this.spawnFighter();
      this.spawnT = (active < 2 + extra ? 0.5 : era.spawnEvery * 1.1) / (1 + extra * 0.8) * (this.fixedQuota ? 0.5 : 1);
    }
    if ((this.squadT -= dt) <= 0) { this.squadT = T.squadronEverySec; this.spawnSquad(); }
    if ((this.heavyT -= dt) <= 0) {
      this.heavyT = T.heavyEverySec;
      if (this.enemies.filter(e => e.k === KIND.heavy).length < 1 + (extra > 1 ? 1 : 0)) this.spawnHeavy();
    }
    if ((this.aceT -= dt) <= 0) { this.aceT = 14; if (progress > 0.25 || this.stage > 0) this.spawnFighter(KIND.ace); }
    if ((this.rescueT -= dt) <= 0) {
      this.rescueT = T.rescueEverySec / (1 + extra * 0.4);
      if (this.chutes.filter(c => !c.owner).length < 2 + extra) this.spawnChute();
    }
    if (era.rocks && (this.rockT -= dt) <= 0) {
      this.rockT = 3.5;
      const p = this.anyPilot();
      if (p && this.enemies.filter(e => e.k === KIND.rock).length < 4) {
        const pt = this.spawnPoint(p, 1.2);
        this.spawn(KIND.rock, pt.x, pt.y, Math.atan2(p.y - pt.y, p.x - pt.x) + this.rand.range(-0.5, 0.5));
      }
    }
  }

  stepSquads(dt) {
    for (const sq of this.squads.values()) {
      sq.t += dt;
      if (sq.t > 1.5) sq.a += sq.turn * dt;
      sq.x += Math.cos(sq.a) * sq.sp * dt;
      sq.y += Math.sin(sq.a) * sq.sp * dt;
    }
  }

  stepEnemies(dt) {
    const era = eraOf(this.stage);
    const tokens = era.tokens + (this.crew - 1) + (this.scale > 0 ? 1 : 0);
    let busy = 0;
    for (const e of this.enemies) if (e.wind > 0 || e.burst > 0) busy++;
    const c = this.center();
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.t += dt;
      const spec = specOf(this.stage, e.k);
      let p = this.pilots.get(e.target);
      if (!p || !p.alive || (this.coop && (e.retarget = (e.retarget || 0) - dt) <= 0)) {
        p = this.nearest(e.x, e.y);
        e.target = p ? p.id : 0;
        e.retarget = 3;
      }
      const sq = e.squad && this.squads.get(e.squad);
      if (sq) this.placeWing(e, sq);
      else if (e.flee) {
        const a = Math.atan2(e.y - c.y, e.x - c.x);
        this.fly(e, spec, a, e.sp * 1.5, dt, 3);
      } else this.move(e, spec, p, dt);

      const ref = p || c;
      const d = Math.hypot(ref.x - e.x, ref.y - e.y);
      const far = Math.hypot(c.x - e.x, c.y - e.y) > T.despawnRadius + (this.coop ? 300 : 0);
      if ((far && e.t > 3) || (sq && sq.t > 14) || (e.flee && e.t > 0 && d > T.despawnRadius)) {
        if (sq) { sq.lost = true; if (--sq.left <= 0) this.squads.delete(sq.id); }
        this.enemies.splice(i, 1);
        continue;
      }
      if (!p || e.flee || e.k === KIND.rock) { e.wind = 0; e.burst = 0; continue; }
      if (d < T.engageRadius && this.onScreen(e, p)) e.seen += dt; else e.seen = Math.max(0, e.seen - dt);
      busy += this.gunnery(e, spec, p, d, dt, !F.attackTokens || busy < tokens);
    }
  }

  fly(e, spec, a, sp, dt, turnMul = 1) {
    if (spec.move === 'hover' || spec.move === 'dart') {
      const k = ease(spec.move === 'dart' ? 4 : 2.5, dt);
      e.vx += (Math.cos(a) * sp - e.vx) * k;
      e.vy += (Math.sin(a) * sp - e.vy) * k;
    } else if (spec.move === 'cruise') {
      e.vx = e.face * sp;
      e.vy += (clamp(Math.sin(a), -0.6, 0.6) * sp - e.vy) * ease(1.5, dt);
    } else if (spec.move === 'drift') {
      // rocks keep their heading
    } else {
      e.a = wrapAngle(turnToward(e.a, a, spec.turn * turnMul * dt));
      e.vx = Math.cos(e.a) * sp; e.vy = Math.sin(e.a) * sp;
      e.face = e.vx < 0 ? -1 : 1;
    }
    e.x += e.vx * dt; e.y += e.vy * dt;
  }

  move(e, spec, p, dt) {
    if (!p) { this.fly(e, spec, e.a, e.sp, dt); return; }
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
    const to = Math.atan2(dy, dx);
    e.modeT -= dt;
    switch (spec.move) {
      case 'dogfight': {
        // Pursue with a little lead, break off after passing close, come back.
        if (e.mode === 0) {
          const lead = clamp(d / 500, 0, 0.6);
          const off = (e.slip || 0) * e.side, nx = -dy / (d || 1), ny = dx / (d || 1);
          const aim = Math.atan2(dy + p.vy * lead + ny * off, dx + p.vx * lead + nx * off);
          this.fly(e, spec, aim, e.sp, dt);
          if (d < 110 || e.modeT <= 0 && d < 300) { e.mode = 1; e.modeT = this.rand.range(0.8, 1.5); e.side = -e.side; }
        } else {
          this.fly(e, spec, e.a + e.side * 0.5, e.sp, dt, 0.6);
          if (e.modeT <= 0) { e.mode = 0; e.modeT = this.rand.range(3, 5); }
        }
        break;
      }
      case 'strafe': {
        // Line up, commit to a straight pass, extend, then loop back.
        if (e.mode === 0) {
          const lead = clamp(d / 600, 0, 0.8);
          const off = (e.slip || 0) * e.side, nx = -dy / (d || 1), ny = dx / (d || 1);
          this.fly(e, spec, Math.atan2(dy + p.vy * lead + ny * off, dx + p.vx * lead + nx * off), e.sp, dt);
          if (d < 240) { e.mode = 1; e.modeT = 1.3; }
        } else if (e.mode === 1) {
          this.fly(e, spec, e.a, e.sp * 1.1, dt);
          if (e.modeT <= 0) { e.mode = 0; e.modeT = 4; }
        }
        break;
      }
      case 'hover': {
        // Hold a station off to one side and jockey vertically.
        if (e.modeT <= 0 || e.mode === 0) {
          e.mode = 1; e.modeT = this.rand.range(2.2, 3.6);
          e.side = dx > 0 ? -1 : 1;
          if (this.rand() < 0.25) e.side = -e.side;
          e.ox = e.side * this.rand.range(170, 300);
          e.oy = this.rand.range(-170, 150);
        }
        const gx = p.x + e.ox + p.vx * 0.8 - e.x, gy = p.y + e.oy + p.vy * 0.8 - e.y;
        const g = Math.hypot(gx, gy);
        const sp = Math.min(e.sp * (d > 450 ? 1.5 : 1), g * 1.8);
        this.fly(e, spec, Math.atan2(gy, gx), sp, dt);
        if (Math.abs(dx) > 30) e.face = dx < 0 ? -1 : 1;
        e.a = e.face > 0 ? 0 : Math.PI;
        break;
      }
      case 'dart': {
        // Saucers: dash to a point near the pilot, hang, dash again.
        if (e.mode === 0 || (e.mode === 2 && e.modeT <= 0)) {
          const ang = this.rand() * TAU, r = this.rand.range(150, 280);
          e.tx = p.x + p.vx * 0.7 + Math.cos(ang) * r;
          e.ty = p.y + p.vy * 0.7 + Math.sin(ang) * r;
          e.mode = 1; e.modeT = 1.6;
        }
        if (e.mode === 1) {
          const gx = e.tx - e.x, gy = e.ty - e.y, g = Math.hypot(gx, gy);
          this.fly(e, spec, Math.atan2(gy, gx), Math.min(e.sp * (d > 450 ? 1.6 : 1.2), g * 4), dt);
          if (g < 20 || e.modeT <= 0) { e.mode = 2; e.modeT = this.rand.range(0.6, 1.2); }
        } else this.fly(e, spec, e.a, 0, dt);
        if (Math.abs(e.vx) > 40) e.face = e.vx < 0 ? -1 : 1;
        e.a = e.face > 0 ? 0 : Math.PI;
        break;
      }
      case 'cruise': {
        if ((dx * e.face < -520) && e.t > 2) { e.face = -e.face; e.a = e.face > 0 ? 0 : Math.PI; }
        this.fly(e, spec, Math.atan2(dy - 120, Math.abs(dx) + 200), e.sp, dt);
        break;
      }
      default:
        e.x += e.vx * dt; e.y += e.vy * dt;
        e.a += dt * 0.8 * e.side;
    }
  }

  onScreen(e, p) { const v = this.sight; return !v || (Math.abs(e.x - p.x) < v.x && Math.abs(e.y - p.y) < v.y); }

  // Returns the change in attack tokens held.
  gunnery(e, spec, p, d, dt, free) {
    const rate = 1 + this.scale * T.loopFireup;
    const inRange = d < T.engageRadius && e.seen > T.engageDelaySec && this.onScreen(e, p);
    if (spec.drop) {
      e.dropCd -= dt * rate;
      if (e.dropCd <= 0 && inRange && p.y - e.y > 90 && Math.abs(p.x + p.vx * 0.8 - e.x) < 160) {
        e.dropCd = spec.drop.every;
        const n = spec.drop.count || 1;
        for (let i = 0; i < n; i++) this.fire('bomb', e.x - e.face * i * 26, e.y + e.r * 0.6, 0, 0, p.id, e.vx * 0.5, 40 + i * 10);
      }
    }
    const gun = spec.gun;
    if (!gun) return 0;
    if (e.burst > 0) {
      e.burstT -= dt;
      if (e.burstT <= 0) {
        this.volley(e, p);
        e.burst--; e.burstT = e.gun.gap || 0.12;
        if (e.burst === 0) return -1;
      }
      return 0;
    }
    if (e.wind > 0) {
      e.wind -= dt;
      if (e.wind <= 0) {
        e.wind = 0;
        e.cd = gun.every * this.rand.range(0.8, 1.3) * (e.squad ? 2.2 : 1);
        const g = e.gun;
        if (g.gap && g.count > 1) { e.burst = g.count; e.burstT = 0; return 0; }
        this.volley(e, p);
        return -1;
      }
      return 0;
    }
    e.cd -= dt * rate;
    if (e.cd > 0 || !inRange || d < T.minFireRange || !free) return 0;
    if (gun.cone && !e.squad && Math.abs(wrapAngle(Math.atan2(p.y - e.y, p.x - e.x) - e.a)) > gun.cone) return 0;
    if (e.squad && this.rand() < 0.5) { e.cd = 1.5; return 0; }
    e.gun = gun;
    if (spec.alt && this.rand() < spec.alt.chance) {
      if (spec.alt.shot === 'missile' && this.shots.filter(s => s.k === SHOT.missile).length >= 1 + this.crew) e.gun = gun;
      else e.gun = { count: 1, ...spec.alt };
    }
    if (e.gun.shot === 'missile' && e.gun === gun && this.shots.filter(s => s.k === SHOT.missile).length >= 3 + this.crew) { e.cd = 1; return 0; }
    e.wind = F.telegraph ? T.telegraphSec : 0.001;
    return 1;
  }

  volley(e, p) {
    const g = e.gun;
    const sp = g.speed * (1 + this.scale * 0.06);
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    const lead = g.shot === 'missile' ? 0 : (d / sp) * 0.55;
    const a = Math.atan2(p.y + p.vy * lead - e.y, p.x + p.vx * lead - e.x);
    const n = g.gap ? 1 : g.count || 1;
    for (let i = 0; i < n; i++) {
      const off = n > 1 ? (i - (n - 1) / 2) * (g.spread || 0.25) : 0;
      const launch = g.shot === 'missile' ? a + this.rand.sign() * 0.5 : a + off;
      this.fire(g.shot, e.x + Math.cos(a) * e.r, e.y + Math.sin(a) * e.r, launch, sp, p.id);
    }
  }

  fire(kind, x, y, a, sp, target, vx, vy) {
    if (this.shots.length >= T.maxShots) return null;
    const s = { id: this.id(), k: SHOT[kind], x, y, vx: vx ?? Math.cos(a) * sp, vy: vy ?? Math.sin(a) * sp, t: 0, target };
    this.shots.push(s);
    return s;
  }

  stepShots(dt) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      const def = SHOTS[s.k];
      let p = this.pilots.get(s.target);
      if (p && !p.alive) p = null;
      stepShot(s, dt, p);
      if (s.t >= (s.life || def.life)) {
        this.shots.splice(i, 1);
        if (def.burst) {
          this.emit('burst', s.x, s.y);
          const n = def.burst + (this.boss?.enraged ? 2 : 0), o = this.rand() * TAU;
          for (let j = 0; j < n; j++) this.fire('bullet', s.x, s.y, o + (j / n) * TAU, 170, s.target);
        }
      }
    }
  }

  stepChutes(dt) {
    const c0 = this.center();
    for (let i = this.chutes.length - 1; i >= 0; i--) {
      const c = this.chutes[i];
      c.t += dt;
      if (c.owner) {
        // Downed wingmen drift with the squadron so they stay reachable.
        const o = this.pilots.get(c.owner);
        if (!o) { this.chutes.splice(i, 1); continue; }
        const dx = c0.x - c.x, dy = c0.y - c.y, d = Math.hypot(dx, dy);
        if (d > 200) { const m = Math.min(d - 200, (d - 200) * 2 * dt + 60 * dt); c.x += (dx / d) * m; c.y += (dy / d) * m; }
        c.y += T.downedDriftSpeed * dt * 0.5;
        continue;
      }
      c.y += T.rescueFallSpeed * dt;
      c.x += Math.sin(c.t * 1.3 + c.ph) * 14 * dt;
      if (c.t > T.rescueLifeSec || Math.hypot(c.x - c0.x, c.y - c0.y) > T.despawnRadius + 200) this.chutes.splice(i, 1);
    }
  }

  // ---- mothership ---------------------------------------------------------
  stepBoss(dt) {
    const b = this.boss;
    if (!b) return;
    const def = eraOf(this.stage).boss;
    b.t += dt;
    const p = this.nearest(b.x, b.y);
    const c = this.coop ? this.anchor : p || this.anchor;
    const sp = def.speed * (b.enraged ? 1.25 : 1);
    const dx = c.x - b.x, dy = c.y - b.y;
    if (def.move === 'cruise') {
      // Sweep past above or below the pilot, then wheel around.
      b.turnT -= dt;
      if (dx * b.face < -430 && b.turnT <= 0) {
        b.face = -b.face; b.turnT = 3; b.side = dy > 0 ? 1 : -1;
        if (Math.abs(dy) < 60) b.side = -b.side;
      }
      b.a = b.face > 0 ? 0 : Math.PI;
      const catchUp = Math.abs(dx) > 600 ? 2.6 : 1;
      const wantY = c.y - b.side * 170 + (p && !this.coop ? p.vy * 0.5 : 0);
      b.vx += (b.face * sp * catchUp - b.vx) * ease(1.8, dt);
      const vy = clamp((wantY - b.y) * 0.9, -150 - (Math.abs(dy) > 400 ? 150 : 0), 150 + (Math.abs(dy) > 400 ? 150 : 0));
      b.vy += (vy - b.vy) * ease(2, dt);
    } else {
      b.turnT -= dt;
      if (b.turnT <= 0) {
        // Take up a station off the pilot's flank, never on top of them.
        b.turnT = 5;
        const base = Math.atan2(-dy, -dx) + this.rand.range(-1.1, 1.1);
        const r = this.coop ? 260 : 330;
        b.ox = Math.cos(base) * r * 1.15; b.oy = Math.sin(base) * r * 0.8;
      }
      const gx = c.x + b.ox - b.x, gy = c.y + b.oy - b.y;
      const g = Math.hypot(gx, gy) || 1, far = Math.hypot(dx, dy);
      const v = Math.min(g * 1.2, sp * (far > 560 ? 2.8 : 1.1));
      b.vx += ((gx / g) * v - b.vx) * ease(1.6, dt);
      b.vy += ((gy / g) * v - b.vy) * ease(1.6, dt);
      if (Math.abs(dx) > 80) b.face = dx < 0 ? -1 : 1;
      b.a = b.face > 0 ? 0 : Math.PI;
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (!p) { b.wind = 0; b.emitLeft = 0; return; }

    const d = hullDist(b, p.x, p.y);
    if (b.emitLeft > 0) {
      b.emitT -= dt;
      if (b.emitT <= 0) { this.bossEmit(b, def, p); b.emitLeft--; }
      return;
    }
    if (b.wind > 0) {
      b.wind -= dt;
      if (b.wind <= 0) { b.wind = 0; this.bossAttack(b, def, p); }
      return;
    }
    b.cd -= dt * (b.enraged ? 1.35 : 1) * (1 + this.scale * T.loopFireup);
    if (b.cd <= 0 && d < 480) {
      let name = def.attacks[b.idx++ % def.attacks.length];
      if (name === 'bombRain' && p.y < b.y + 40) name = 'aimed';
      if (name === 'launch' && this.enemies.length > 3 + this.crew) name = 'fan';
      b.atk = ATTACKS.indexOf(name);
      b.wind = T.bossTelegraphSec;
      b.cd = def.every;
      this.emit('charge', b.x, b.y, 0, 0, b.atk);
    }
  }

  bossAttack(b, def, p) {
    const name = ATTACKS[b.atk];
    const hard = b.enraged ? 1 : 0;
    const a = Math.atan2(p.y - b.y, p.x - b.x);
    const sp = def.shotSpeed * (1 + this.scale * 0.06);
    this.emit('fire', b.x, b.y, 0, 0, b.atk);
    const seq = (n, gap) => { b.emitLeft = n; b.emitT = 0; b.gap = gap; b.aim = a; };
    switch (name) {
      case 'fan': {
        const n = 5 + hard * 2;
        for (let i = 0; i < n; i++) this.fire(def.shot, b.x, b.y, a + (i - (n - 1) / 2) * 0.2, sp, p.id);
        if (hard) seq(1, 0.45);
        break;
      }
      case 'ring': {
        const n = 10 + hard * 4;
        for (let i = 0; i < n; i++) this.fire(def.shot, b.x, b.y, a + (i / n) * TAU + 0.13, sp * 0.8, p.id);
        break;
      }
      case 'aimed': seq(4 + hard * 2, 0.16); break;
      case 'bombRain': seq(7 + hard * 3, 0.16); break;
      case 'flak': seq(3 + hard, 0.35); break;
      case 'missiles': seq(2 + hard, 0.35); break;
      case 'rockets': seq(5 + hard * 2, 0.13); break;
      case 'spiral': b.spin = a; seq(10 + hard * 4, 0.13); break;
      case 'orbs': seq(2 + hard, 0.5); break;
      case 'launch':
        for (let i = 0; i < 3; i++) {
          const ang = a + (i - 1) * 0.9;
          this.spawn(KIND.fighter, b.x + Math.cos(ang) * 60, b.y + Math.sin(ang) * 60, ang, { target: p.id, cd: 2 });
        }
        break;
    }
  }

  bossEmit(b, def, p) {
    const name = ATTACKS[b.atk];
    const sp = def.shotSpeed * (1 + this.scale * 0.06);
    const d = Math.hypot(p.x - b.x, p.y - b.y);
    const lead = (d / sp) * 0.5;
    const a = Math.atan2(p.y + p.vy * lead - b.y, p.x + p.vx * lead - b.x);
    b.emitT = b.gap;
    const along = () => b.x + this.rand.range(-0.7, 0.7) * b.len;
    switch (name) {
      case 'fan': {
        const n = 6;
        for (let i = 0; i < n; i++) this.fire(def.shot, b.x, b.y, a + (i - (n - 1) / 2) * 0.2, sp, p.id);
        break;
      }
      case 'aimed': this.fire(def.shot === 'rocket' ? 'shell' : def.shot, b.x + b.face * b.len * 0.4, b.y, a, sp * 1.2, p.id); break;
      case 'bombRain': this.fire('bomb', b.x + (b.emitLeft - 4) * 30, b.y + b.r * 0.7, 0, 0, p.id, b.vx * 0.6 + (p.x - b.x) * 0.25, 60); break;
      case 'flak': {
        const tx = p.x + p.vx * 0.9 + this.rand.range(-90, 90), ty = p.y + p.vy * 0.9 + this.rand.range(-90, 90);
        const s = this.fire('flak', b.x, b.y, 0, 0, p.id, (tx - b.x) / 1.1, (ty - b.y) / 1.1);
        if (s) s.life = 1.1;
        break;
      }
      case 'missiles': this.fire('missile', along(), b.y, -Math.PI / 2 + this.rand.range(-1, 1) + (p.y > b.y ? Math.PI : 0), 170, p.id); break;
      case 'rockets': this.fire('rocket', b.x + b.face * b.len * 0.5, b.y + 10, b.aim + (b.emitLeft - 3) * 0.16, 280, p.id); break;
      case 'spiral': {
        b.spin += 0.38;
        const arms = b.enraged ? 3 : 2;
        if (this.shots.length > 40) break;
        for (let i = 0; i < arms; i++) this.fire('plasma', b.x, b.y, b.spin + (i / arms) * TAU, sp * 0.85, p.id);
        break;
      }
      case 'orbs':
        for (let i = -1; i <= 1; i++) this.fire('orb', b.x, b.y + 20, a + i * 0.45, 180, p.id);
        break;
    }
  }
}
