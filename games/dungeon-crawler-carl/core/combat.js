// Combat: the player's moves, abilities, mob and boss brains, companions.
import { T, F } from './tuning.js';
import { MOBS, BOSSES, ABILITIES, ITEMS } from './data.js';
import * as S from './state.js';
import { moveIn, route, clear, clampIn, walkable } from './layout.js';
import { clamp, dist, angleTo, wrap, turn, inShape, TAU } from './util.js';

const MELEE = {
  light: { dur: 'lightS', at: 'lightHitAt', mult: [1, 1.1, 1.5], kb: 0.5 },
  heavy: { dur: 'heavyS', at: 'heavyHitAt', mult: 1, kb: 1.4 },
  stomp: { dur: 'stompS', at: 'stompHitAt', mult: 1, kb: 1 },
};

export const alive = e => e && !e.dead && !e.gone;
export const hostile = e => e.team === 'foe' && alive(e) && !e.passive;

export const Combat = {
  // ------------------------------------------------------------ spawning
  spawnFoe(kind, x, z, o = {}) {
    const boss = BOSSES[kind], d = boss || MOBS[kind], c = S.curve(this.s.lvl), diff = this.diff;
    const p = clampIn(this.L, x, z, Math.min(1.5, d.r + 0.2));
    const hp = boss ? c.hit * d.hp * 11 * T.bossHp * diff.hp : c.hit * 6.5 * d.hp * T.foeHp * diff.hp * (o.hpK || 1);
    const e = this.ent({ kind, def: d, look: d.look, team: 'foe', x: p.x, z: p.z, r: d.r, hp, max: hp, name: d.name, lvl: d.lvl, boss: !!boss,
      dmg: c.hp * (boss ? 0.16 : 0.13) * d.dmg * (boss ? T.bossDmg : T.foeDmg) * diff.dmg * (o.dmgK || 1), ai: boss ? 'boss' : d.ai, cd: T.spawnGraceS + this.r() * 0.9, st: 'idle', stT: 0, ...o });
    e.yaw = angleTo(e, this.p);
    if (boss) { e.move = 0; e.floor = (o.until || 0) * hp; e.hp = hp * (o.start || 1); e.cd = 1.5; }
    if (d.fly) e.y = 1.2;
    this.emit('spawn', { e });
    return e;
  },
  foes() { return this.ents.filter(hostile); },
  nearestFoe(from, max = 1e9, cone) {
    let best = null, bs = 1e9;
    for (const e of this.ents) {
      if (!hostile(e) || e.untarget) continue;
      const d = dist(from, e) - e.r; if (d > max) continue;
      let sc = d;
      if (cone !== undefined) { const a = Math.abs(wrap(angleTo(from, e) - cone)); sc += a * 2.2; }
      if (sc < bs) { bs = sc; best = e; }
    }
    return best;
  },

  // ------------------------------------------------------------ player actions
  act(a) {
    const p = this.p;
    if (!p || p.dead || this.mode !== 'play') return false;
    if (this.ride) return this.rideAct(a);
    if (a === 'use') return this.interact();
    if (this.locked) return false;
    const story = this.storyAct(a);
    if (story === 'block') return false;
    if (a === 'roll') return this.tryRoll();
    if (MELEE[a]) return this.tryMelee(a);
    if (ABILITIES[a]) return this.tryAbility(a);
    return false;
  },
  queue(a) { if (F.buffer) this.buf = { a, t: T.bufferMs / 1000 }; return false; },
  canAct() { const m = this.p.mv; return !m || (m.kind !== 'roll' ? m.t >= m.dur * (m.kind === 'light' ? T.lightCancelAt : 0.75) : m.t >= m.dur * 0.85); },
  aimDir() { const i = this.input; return Math.hypot(i.mx, i.mz) > 0.2 ? Math.atan2(i.mx, i.mz) : this.p.yaw; },

  tryRoll() {
    const p = this.p;
    if (p.drag || p.carry) return this.refuse('Your hands are full');
    if (p.mv?.kind === 'roll' || p.rollCd > 0) return p.rollCd < T.bufferMs / 1000 || p.mv ? this.queue('roll') : false;
    const a = this.aimDir();
    p.mv = { kind: 'roll', t: 0, dur: T.rollS, a }; p.yaw = a; p.inv = T.rollInvulnS; p.rollCd = T.rollCooldownS * this.D.dodgeK; p.rollAt = this.time;
    this.buf = null; this.emit('anim', { e: p, a: 'roll', dur: T.rollS + 0.1 }); this.emit('sfx', { n: 'roll', e: p });
    return true;
  },
  tryMelee(kind) {
    const p = this.p, M = MELEE[kind];
    if (p.drag || p.carry) return this.refuse('Your hands are full');
    if (this.safe && !this.allowSafe(kind)) return this.refuse('No fighting in a safe zone');
    if (!this.canAct()) return this.queue(kind);
    if (kind !== 'light' && (p.cds[kind] || 0) > 0) return p.cds[kind] < 0.25 ? this.queue(kind) : this.refuse('Not ready');
    let a = this.aimDir();
    const tgt = F.magnet ? this.nearestFoe(p, T.magnetM, a) : this.nearestFoe(p, T.meleeReachM, a);
    let lunge = 0.4;
    if (tgt) {
      const ta = angleTo(p, tgt), moving = Math.hypot(this.input.mx, this.input.mz) > 0.2;
      if (!moving || Math.abs(wrap(ta - a)) < T.magnetConeDeg * Math.PI / 180 || dist(p, tgt) < 2) { a = ta; lunge = clamp(dist(p, tgt) - tgt.r - 1.1, 0, T.lungeMaxM); }
    } else if (this.focusPt) a = angleTo(p, this.focusPt);
    if (kind === 'light') { p.combo = this.time - p.lastSwing < T.comboResetS ? (p.combo + 1) % 3 : 0; p.lastSwing = this.time; }
    if (kind === 'heavy') p.cds.heavy = T.heavyCooldownS;
    if (kind === 'stomp') p.cds.stomp = T.stompCooldownS;
    const dur = T[M.dur] * (p.cat ? 0.8 : 1);
    p.mv = { kind, t: 0, dur, at: dur * T[M.at], a, lunge, combo: p.combo, hit: false };
    p.yaw = a; this.buf = null;
    const anim = kind === 'light' ? (p.combo === 2 ? 'kick' : 'slash') : kind === 'heavy' ? 'heavy' : 'stomp';
    this.emit('anim', { e: p, a: anim, dur: dur * 1.15, lead: 0.45 }); this.emit('sfx', { n: kind === 'light' ? 'swing' : 'swingHeavy', e: p });
    return true;
  },
  landMelee(m) {
    const p = this.p, D = this.D, M = MELEE[m.kind];
    const kick = m.kind === 'stomp' || (m.kind === 'light' && m.combo === 2);
    const base = p.cat ? this.DD.claw * 1.6 : m.kind === 'light' ? D.punch * M.mult[m.combo] : m.kind === 'heavy' ? D.heavy : D.kick;
    const shape = m.kind === 'stomp' ? { shape: 'circle', x: p.x, z: p.z, r: T.stompRadiusM } : { shape: 'cone', x: p.x, z: p.z, a: m.a, r: T.meleeReachM + (m.kind === 'heavy' ? 0.5 : 0), arc: T.meleeArcDeg * Math.PI / 180 };
    let n = 0, first = null, near = 1e9;
    this.batch = 0;
    if (m.kind !== 'stomp') for (const e of this.ents) if (hostile(e) && inShape(shape, e.x, e.z, e.r)) { const d = dist(p, e) - e.r; if (d < near) { near = d; first = e; } }
    for (const e of this.ents) {
      if (!hostile(e) || !inShape(shape, e.x, e.z, e.r)) continue;
      if (e.def.fly && e.y > 1 && m.kind === 'stomp') continue;
      const dmg = base * (kick && e.def.small ? D.smush : 1) * (first && e !== first ? T.cleaveMult : 1);
      this.damage(e, dmg, p, { kind: m.kind, kick, kb: M.kb * (m.combo === 2 && m.kind === 'light' ? 2 : 1), stun: m.kind === 'stomp' ? 0.8 : (D.fx.stun && this.r() < D.fx.stun ? 1.5 : 0) });
      if (e.def.acid && !kick) this.hurt(e.dmg * 0.25, e, { dot: true, why: 'Acid burns your knuckles. Kick slimes instead.' });
      n++;
    }
    this.endBatch();
    if (m.kind === 'stomp') this.emit('fx', { n: 'stomp', x: p.x, z: p.z, r: T.stompRadiusM });
    if (n) { this.hitStop(m.kind === 'light' ? T.hitStopLightMs : T.hitStopHeavyMs); this.shake(m.kind === 'light' ? 0.12 : 0.3); }
    this.did(m.kind, n);
    if (m.kind === 'light' && m.combo === 2) this.did('stomp', n);
  },

  tryAbility(a) {
    const p = this.p, A = ABILITIES[a], s = this.s, forced = this.wants(a);
    if (A.passive) return false;
    if (!forced && !S.available(s, a)) return this.refuse(A.item && S.knows(s, a) ? `Out of ${A.name}` : 'Not learned yet');
    if (p.cat && a !== 'missile') return this.refuse('Donut has her claws');
    if (!forced && (p.cds[a] || 0) > 0) return p.cds[a] < 0.25 ? this.queue(a) : this.refuse(`${A.name} is recharging`);
    const donut = A.donut && !p.cat ? this.donut : p;
    if (A.donut && !p.cat && (!this.donut || this.donut.hidden) && !forced) return this.refuse('Donut is not here');
    const caster = donut && !donut.hidden ? donut : p;
    const offensive = ['missile', 'bomb', 'jug', 'shuriken', 'sling', 'scratch', 'raise', 'fog'].includes(a);
    if (offensive && this.safe && !forced) return this.refuse('Not in a safe zone');
    if (!forced && A.mana && caster.mana < A.mana && !(a === 'heal' && p.mana >= 1.5)) return this.refuse(A.donut ? 'Donut is out of mana' : 'Not enough mana');
    const tgt = this.nearestFoe(p, 22, this.aimDir());
    const aim = tgt ? { x: tgt.x, z: tgt.z } : this.focusPt || clampIn(this.L, p.x + Math.sin(p.yaw) * 8, p.z + Math.cos(p.yaw) * 8);
    if (['missile', 'shuriken', 'sling', 'scratch'].includes(a) && !tgt && !forced) return this.refuse('No target in range');
    if ((a === 'heal' || a === 'potion') && !forced && p.hp >= p.max) return this.refuse('Already at full health');
    let used = A.item;
    if (!forced) {
      if (A.item) used = S.spend(s, a);
      if (A.mana) caster.mana = Math.max(0, caster.mana - A.mana);
      p.cds[a] = a === 'heal' ? T.healCooldownS : a === 'potion' ? T.potionCooldownS : a === 'taunt' ? T.tauntCooldownS : A.cd;
    }
    const face = () => { if (tgt || this.focusPt) { p.yaw = angleTo(p, aim); } };
    const D = this.D;
    switch (a) {
      case 'heal': this.healP(0.22 + D.st.int * 0.01); this.emit('anim', { e: p, a: 'cast', dur: 0.5 }); break;
      case 'potion': this.healP(0.5); this.emit('anim', { e: p, a: 'drink', dur: 0.5 }); this.emit('sfx', { n: 'drink', e: p }); break;
      case 'missile':
        caster.yaw = angleTo(caster, aim);
        this.shoot({ from: caster, team: 'ally', kind: 'missile', tgt, x: aim.x, z: aim.z, speed: 26, dmg: this.DD.bolt * 2.2, stun: 1.0, big: 1 });
        this.emit('anim', { e: caster, a: 'roar', dur: 0.5 }); break;
      case 'bomb': case 'jug':
        face(); this.emit('anim', { e: p, a: 'throw', dur: 0.45, lead: 0.5 });
        this.lob({ from: p, team: 'ally', kind: a === 'jug' ? 'jug' : used === 'hoblobber' ? 'grenade' : 'bomb', x: aim.x, z: aim.z, r: D.bombR * (a === 'jug' ? 0.9 : 1), dmg: D.bomb * (a === 'jug' ? 0.6 : 1), t: 0.55 });
        break;
      case 'shuriken': case 'sling':
        face(); this.emit('anim', { e: p, a: 'throw', dur: 0.3, lead: 0.6 });
        this.shoot({ from: p, team: 'ally', kind: a, tgt, x: aim.x, z: aim.z, speed: 30, dmg: a === 'sling' ? D.punch * 0.6 * (1 + (s.skills.slingshot || 0) * 0.05) : D.punch * 0.7 });
        break;
      case 'fog': {
        const dur = used === 'smoke' ? 4 : 6; this.fogT = dur;
        for (const e of this.foes()) { e.conf = e.boss ? dur * 0.5 : dur; if (e.st === 'wind') this.cancelAtk(e); }
        this.emit('fx', { n: 'fog', x: p.x, z: p.z, r: 8, dur }); break;
      }
      case 'raise': {
        let c = null; for (const e of this.ents) if (e.dead && e.team === 'foe' && !e.boss && !e.raised && !e.gone && (!c || dist(e, p) < dist(c, p))) c = e;
        const kind = c ? c.kind : 'clurichaun';
        if (!c && !forced) { p.cds[a] = 0; caster.mana += A.mana; return this.refuse('No corpse to raise'); }
        if (c) { c.raised = true; c.gone = true; }
        const z = this.addAlly(kind, c ? c.x : p.x + 1.5, c ? c.z : p.z + 1, { zombie: true, life: 25 });
        this.emit('fx', { n: 'raise', x: z.x, z: z.z }); this.emit('anim', { e: caster, a: 'roar', dur: 0.6 }); break;
      }
      case 'shell':
        this.shell = { x: p.x, z: p.z, r: 4.5, t: 8 };
        this.emit('fx', { n: 'shell', x: p.x, z: p.z, r: 4.5, dur: 8 }); this.emit('anim', { e: p, a: 'cast', dur: 0.5 }); break;
      case 'puddle': {
        const d = this.aimDir(); let q = { x: p.x, z: p.z };
        for (let k = 10; k > 1; k--) { const x = p.x + Math.sin(d) * k, z = p.z + Math.cos(d) * k; if (walkable(this.L, x, z, 0.6) && clear(this.L, p.x, p.z, x, z)) { q = { x, z }; break; } }
        this.emit('fx', { n: 'teleport', x: p.x, z: p.z }); p.x = q.x; p.z = q.z; this.emit('fx', { n: 'teleport', x: p.x, z: p.z }); this.healP(0.15); break;
      }
      case 'scratch': this.scratch(used, tgt); break;
      case 'taunt':
        this.emit('anim', { e: p, a: 'roar', dur: 1.1 }); this.emit('sfx', { n: 'cheer', e: p });
        this.addHype(this.foes().length ? T.hypePerTaunt * 1.5 : T.hypePerTaunt * 0.4, 'taunt'); this.tally('taunt', 10, 'taunt10'); break;
    }
    this.buf = null;
    this.did(a, 1);
    return true;
  },
  scratch(id, tgt) {
    const p = this.p; this.feat('scratch');
    if (!tgt) return;
    if (id === 'scratcher') {
      if (this.r() < 0.5) { this.note('FIREBALL!', 'gold'); this.blast({ x: tgt.x, z: tgt.z, r: 5, dmg: this.D.bomb * 3, team: 'ally', kind: 'fireball', from: p }); }
      else { this.note('Custard. Delicious, healing custard.', 'pink'); tgt.hp = Math.min(tgt.max, tgt.hp + tgt.max * 0.3); this.emit('fx', { n: 'custard', x: tgt.x, z: tgt.z }); }
      return;
    }
    const k = this.r.int(5);
    if (k === 0) { S.give(this.s, 'gold', 500); this.note('Gold Rush! +500 gold', 'gold'); this.emit('fx', { n: 'coins', x: tgt.x, z: tgt.z }); }
    else if (k === 1) { p.buffs.might = 12; this.note('Gold Rush! Double damage for 12 seconds', 'gold'); }
    else if (k === 2) { this.note('Gold Rush! Jackpot strike', 'gold'); this.damage(tgt, tgt.boss ? tgt.max * 0.15 : tgt.max, p, { kind: 'blast' }); }
    else if (k === 3) { this.note('Gold Rush... the mob splits in two', 'pink'); if (!tgt.boss) this.spawnFoe(tgt.kind, tgt.x + 1, tgt.z, { wave: tgt.wave }); }
    else { this.note('Gold Rush... the mob is shielded for 5 seconds', 'pink'); tgt.shieldT = 5; }
  },
  useItem(id) {
    const it = ITEMS[id], p = this.p, s = this.s;
    if (!it?.use || !S.count(s, id) || p.dead) return false;
    const map = { potion: 'potion', fogscroll: 'fog', smoke: 'fog', scratcher: 'scratch', goldrush: 'scratch' };
    if (map[id]) { const m = this.mode; this.mode = 'play'; const ok = this.tryAbility(map[id]); this.mode = m; return ok; }
    switch (it.use) {
      case 'mana': p.mana = p.maxMana; if (this.donut) this.donut.mana = this.donut.maxMana; this.emit('fx', { n: 'mana', x: p.x, z: p.z }); break;
      case 'cure': p.debuffs = {}; this.emit('fx', { n: 'heal', x: p.x, z: p.z }); break;
      case 'bandage': if (!this.healP(0.15)) return false; break;
      case 'snack': if (!this.healP(0.1)) return false; break;
      case 'scroll': if (!this.healP(0.4)) return false; break;
      case 'iron': p.buffs.iron = 20; this.emit('fx', { n: 'buff', x: p.x, z: p.z }); break;
      case 'immune': delete p.debuffs.taint; p.buffs.immune = 30; this.emit('fx', { n: 'buff', x: p.x, z: p.z }); break;
      case 'trap': this.zones.push({ x: p.x, z: p.z, r: 3, t: 12, dps: this.D.punch * 1.5, team: 'ally', kind: 'spikes', id: ++this.uid }); break;
      case 'alarm': for (const e of this.foes()) if (dist(e, p) < 12 && !e.boss) { e.stun = 2.5; this.cancelAtk(e); } this.emit('fx', { n: 'alarm', x: p.x, z: p.z }); break;
    }
    S.take(s, id, 1); this.emit('inv');
    return true;
  },
  healP(frac) {
    const p = this.p;
    if (p.debuffs.taint > 0) { this.refuse('The Taint blocks all healing'); return false; }
    const n = Math.min(p.max - p.hp, p.max * frac); p.hp += n;
    this.emit('heal', { e: p, n: Math.round(n) });
    return true;
  },

  // ------------------------------------------------------------ damage
  damage(e, amt, src, o = {}) {
    if (!alive(e)) return 0;
    if (e.invuln || e.shieldT > 0) { this.emit('hit', { e, n: 0, blocked: true, src, kind: o.kind }); return 0; }
    const mine = src === this.p;
    let crit = false;
    if (mine && !o.dot) { if (this.r() < this.D.crit) { crit = true; amt *= T.critMult; } if (this.favorT > 0) amt *= T.favorMult; if (this.p.buffs.might > 0) amt *= 2; }
    if (e.weakT > 0) { amt *= T.weakMult; crit = true; }
    if (e.boss && o.kind === 'blast') amt *= 0.6;
    if (e.boss && o.dot) amt *= 0.5;
    if (e.boss && src !== this.p) amt *= 0.6;
    if (e.def.weak === 'throat' && e.st === 'wind') { amt *= 1.8; crit = true; }
    if (e.def.fireWeak && (o.fire || o.kind === 'blast')) amt *= 2;
    if (e.boss && e.kind === 'swineball' && !(e.weakT > 0)) amt *= 0.35;
    if (o.kind === 'shuriken') { e.stars = (e.stars || 0) + 1; amt *= 1.08 ** Math.min(e.boss ? 10 : 20, e.stars); }
    amt *= 1 + (this.r() * 2 - 1) * T.variancePct / 100;
    amt = Math.max(1, amt);
    // a required finisher: the last sliver waits for the named move
    const need = this.goal?.need;
    let floor = e.floor || 0;
    if (need === 'stomp' && e.wave && !o.kick) floor = Math.max(floor, 1);
    e.hp = Math.max(floor, e.hp - amt);
    e.aggro = true; e.lastHit = this.time;
    if (mine && this.goal) this.goal.struck = true;
    if (o.kb && F.knockback && !e.boss && !(e.st === 'wind' && o.kb < 1) && e.ai !== 'turret' && e.ai !== 'still' && src) { const a = angleTo(src, e), k = T.knockbackMps * o.kb / Math.max(0.7, e.def.hp); e.kx = Math.sin(a) * k; e.kz = Math.cos(a) * k; }
    if (!e.boss) {
      const poise = this.time < (e.poise || 0);
      if (o.stun && !poise) { e.stun = Math.max(e.stun || 0, o.stun); e.poise = this.time + o.stun + 2.5; this.cancelAtk(e); if (e.def.fly) e.ground = 3; }
      else if (mine && !poise && e.st === 'wind' && e.ai !== 'brute' && o.kind === 'heavy') { this.cancelAtk(e); e.cd = Math.max(e.cd, 0.6); e.poise = this.time + 3; }
      if (o.kind === 'sling' && e.def.fly && this.time > (e.slingOk || 0)) { e.ground = 4; e.stun = 1.5; e.slingOk = this.time + T.slingGroundGapS; this.cancelAtk(e); }
    } else if (o.kind === 'heavy' && e.kind === 'ralph' && !(e.stun > 0) && this.time > (e.stunOk || 0) && (e.weakT > 0 || this.r() < 0.25)) { e.stun = 2.5; e.weakT = 2.5; e.stunOk = this.time + 10; this.cancelAtk(e); this.emit('weak', { e, dur: 2.5, stun: true }); }
    if (src === this.donut && this.DD.fx.sepsis && this.r() < this.DD.fx.sepsis) e.dot = { t: 4, dps: this.DD.bolt * 0.4, src };
    this.emit('hit', { e, n: Math.round(amt), crit, src, kind: o.kind, weak: e.weakT > 0, dot: o.dot });
    if (mine && !o.dot) { this.addHype(T.hypePerHit * (crit ? 2 : 1)); this.dealt += amt / e.max * (e.boss ? 400 : 20); }
    if (e.hp <= 0) this.kill(e, src, o);
    else if (e.boss && e.floor && e.hp <= e.floor) { e.beaten = true; this.cancelAtk(e); }
    return amt;
  },
  kill(e, src, o = {}) {
    e.dead = true; e.hp = 0; e.deadT = 0; this.cancelAtk(e);
    if (o.kind === 'dot') e.kx = e.kz = 0;
    else if (e.kx || e.kz) {
      if (o.at) { const a = dist(o.at, e) > 0.2 ? angleTo(o.at, e) : e.yaw + Math.PI, k = T.blastThrowMps * clamp(1.3 - dist(o.at, e) / (o.r || 5), 0.5, 1.2); e.kx = Math.sin(a) * k; e.kz = Math.cos(a) * k; }
      else { e.kx *= T.corpseCarry; e.kz *= T.corpseCarry; }
    }
    this.emit('die', { e, src, kind: o.kind });
    if (e.team !== 'foe') return;
    const s = this.s; s.kills++;
    const xp = e.boss ? 150 : Math.round(e.def.xp * (1 + s.lvl * 0.15));
    this.gainXp(xp); this.score(e.boss ? 2500 : Math.round(e.def.xp * 5 * (1 + this.hype / 100)));
    if (this.batch !== undefined && this.batch !== null) this.batch++;
    if (src === this.p || src === this.donut) this.addHype(T.hypePerKill * (e.boss ? 8 : e.def.small ? 0.5 : 1), src === this.donut ? 'donut' : 'kill');
    if (!e.boss && this.r() < 0.3) { const g = 1 + this.r.int(3 + s.lvl); this.drops.push({ id: ++this.uid, x: e.x, z: e.z, gold: g, t: 0 }); }
    else if (!e.boss && this.r() < 0.07) this.drops.push({ id: ++this.uid, x: e.x, z: e.z, item: this.r.pick(['potion', 'potion', S.knows(s, 'bomb') ? 'dynamite' : 'bandage', S.knows(s, 'jug') ? 'jug' : 'mana']), t: 0 });
    if (src === this.p) this.hitStop(T.hitStopKillMs);
    if (o.kick) this.tally('stomp', 10, 'stomp10');
    if (s.kills >= 10) this.feat('k10'); if (s.kills >= 50) this.feat('k50'); if (s.kills >= 150) this.feat('k150');
    this.practice(o.kick ? 'foot' : o.kind === 'blast' ? 'explosives' : 'pugilism', src);
    if (e.boss) { this.slowMo(); this.shake(0.8); for (const f of this.foes()) if (f.add) { f.dead = true; f.deadT = 0; this.cancelAtk(f); this.emit('die', { e: f }); } }
    else if (e.wave && !this.foes().some(f => f.wave) && !this.goal?.queue?.length && !this.goal?.waves?.length) this.slowMo(0.5);
    const corpses = this.ents.filter(c => c.dead && !c.gone && c.team === 'foe');
    if (corpses.length > T.maxCorpses) corpses[0].gone = true;
  },
  /** A body keeps sliding after the killing blow. */
  slide(e, dt) {
    if (!e.kx && !e.kz) return;
    moveIn(this.L, e, e.kx * dt, e.kz * dt, Math.min(e.r, 0.8)); const k = Math.exp(-6 * dt); e.kx *= k; e.kz *= k;
    if (Math.abs(e.kx) + Math.abs(e.kz) < 0.1) e.kx = e.kz = 0;
  },
  endBatch(blast) {
    const n = this.batch; this.batch = null;
    if (n >= 2) { this.addHype(T.hypePerMulti * n / 2, 'big'); if (n >= 3) this.note(`${n}× multi-kill!`, 'gold'); }
    if (blast && n >= 3) this.feat('multi3'); if (blast && n >= 6) this.feat('multi6');
  },
  practice(k, src) {
    if (src !== this.p || !this.s.skills[k]) return;
    const t = this.s.tally; t['p_' + k] = (t['p_' + k] || 0) + 1;
    if (t['p_' + k] >= 25 && this.s.skills[k] < 12) { t['p_' + k] = 0; this.s.skills[k]++; this.emit('skill', { k, n: this.s.skills[k] }); this.refresh(); }
  },
  hurt(amt, src, o = {}) {
    const p = this.p;
    if (p.dead || this.god || this.mode !== 'play') return false;
    if (!o.dot) {
      if (p.inv > 0) {
        if (p.mv?.kind === 'roll' || this.time - (p.rollAt ?? -9) < T.rollS + 0.1) this.dodged();
        return false;
      }
      if (F.mercy && p.mercy > 0) return false;
    }
    if (this.shell && dist(p, this.shell) < this.shell.r && !o.dot) return false;
    amt *= 1 - this.D.armor;
    if (p.buffs.iron > 0) amt *= 0.5;
    if (src?.def?.fairy && S.count(this.s, 'goblinpass')) amt *= 1.2;
    if (F.lastSliver && p.hp < p.max * T.lastSliverPct / 100) amt *= T.lastSliverArmor;
    if (o.dot && this.D.fx.resist) amt *= 1 - this.D.fx.resist;
    p.hp -= amt; this.tookHit = true; p.hurtAt = this.time;
    if (!o.dot) {
      p.mercy = T.mercyS; this.shake(0.25 + amt / p.max * 2);
      if (this.D.fx.reflect && src && alive(src) && src.team === 'foe') this.damage(src, amt * this.D.fx.reflect * 3, p, { dot: true, kind: 'reflect' });
      const db = o.debuff || src?.def?.debuff;
      if (db && !p.buffs.immune) {
        if (db === 'taint' && (this.goal?.taint || this.r() < 0.15)) this.afflict('taint', 6);
        if (db === 'poison' && !this.D.fx.resist && this.r() < 0.3) this.afflict('poison', 5);
      }
      if (p.hp < p.max * 0.3) this.chatter('hurt');
    }
    this.emit('hurt', { e: p, n: Math.round(amt), src, dot: o.dot });
    if (p.hp <= 0) { p.hp = 0; this.fail(o.why || (src ? `Killed by ${src.boss ? '' : 'a '}${src.name || 'something nasty'}` : 'You died')); }
    return true;
  },
  afflict(k, t) { if (!(this.p.debuffs[k] > 0)) this.emit('debuff', { k }); this.p.debuffs[k] = Math.max(this.p.debuffs[k] || 0, t); },
  dodged() {
    if (this.time - (this.lastDodge ?? -9) < 1) return;
    this.lastDodge = this.time; this.addHype(T.hypePerDodge, 'dodge'); this.score(50);
    this.p.buffs.might = Math.max(this.p.buffs.might || 0, 2);
    this.emit('dodge', { e: this.p }); this.tally('dodge', 5, 'dodge5');
  },

  // ------------------------------------------------------------ projectiles, blasts, telegraphs
  shoot(o) {
    const f = o.from, y = f.cat || f === this.donut ? (f.perch ? 1.9 : 0.5) : (f.y || 0) + 1.3;
    const pr = { id: ++this.uid, x: f.x, y, z: f.z, t: 0, life: 2, ...o };
    const tx = o.tgt ? o.tgt.x : o.x, tz = o.tgt ? o.tgt.z : o.z, d = Math.hypot(tx - f.x, tz - f.z) || 1;
    pr.vx = (tx - f.x) / d * o.speed; pr.vz = (tz - f.z) / d * o.speed;
    this.shots.push(pr); this.emit('shoot', { pr });
    return pr;
  },
  lob(o) {
    const f = o.from, dx = o.x - f.x, dz = o.z - f.z, d = Math.hypot(dx, dz);
    if (d > 16) { o.x = f.x + dx / d * 16; o.z = f.z + dz / d * 16; }
    const pr = { id: ++this.uid, lob: true, sx: f.x, sz: f.z, x: f.x, y: 1.6, z: f.z, tx: o.x, tz: o.z, ...o, t: 0, dur: o.t };
    pr.x = f.x; pr.z = f.z; this.shots.push(pr); this.emit('shoot', { pr });
    if (o.team === 'foe') pr.tele = this.tele({ shape: 'circle', x: o.x, z: o.z, r: o.r, dur: o.t, dmg: o.dmg, src: f, kind: o.kind });
    return pr;
  },
  blast(o) {
    this.emit('blast', { x: o.x, z: o.z, r: o.r, kind: o.kind });
    if (this.goal) this.goal.blasted = true;
    this.shake(clamp(0.6 - dist(o, this.p) * 0.03, 0.15, 0.6));
    this.batch = 0;
    for (const e of this.ents) if (hostile(e) && dist(e, o) < o.r + e.r) this.damage(e, o.dmg, o.from || this.p, { kind: 'blast', kb: 1.5, at: o, r: o.r, fire: o.kind === 'jug' || o.kind === 'fireball', stun: 0.6 });
    this.endBatch(true);
    if (o.kind === 'jug') this.zones.push({ id: ++this.uid, x: o.x, z: o.z, r: o.r, t: 5, dps: this.D.fire, team: 'ally', kind: 'fire' });
  },
  tele(o) { const t = { id: ++this.uid, t: 0, ...o }; this.teles.push(t); return t; },
  cancelAtk(e) {
    if (e.tele) { e.tele.dead = true; e.tele = null; }
    if (e.st === 'wind' || e.st === 'dash') { e.st = 'idle'; e.stT = 0; }
    e.token = false;
  },
  stepShots(dt) {
    for (const pr of this.shots) {
      pr.t += dt;
      if (pr.lob) {
        const k = Math.min(1, pr.t / pr.dur);
        pr.x = pr.sx + (pr.tx - pr.sx) * k; pr.z = pr.sz + (pr.tz - pr.sz) * k; pr.y = 1.6 * (1 - k) + Math.sin(k * Math.PI) * 3;
        if (k >= 1) { pr.dead = true; if (pr.team === 'ally') this.blast({ ...pr, x: pr.tx, z: pr.tz }); }
        continue;
      }
      if (pr.tgt && alive(pr.tgt)) {
        const dx = pr.tgt.x - pr.x, dz = pr.tgt.z - pr.z, d = Math.hypot(dx, dz) || 1, ty = (pr.tgt.y || 0) + (pr.tgt.boss ? 1.8 : 0.8);
        pr.vx = dx / d * pr.speed; pr.vz = dz / d * pr.speed; pr.y += (ty - pr.y) * Math.min(1, dt * 8);
        if (d < pr.tgt.r + 0.4 + pr.speed * dt) {
          pr.dead = true; this.damage(pr.tgt, pr.dmg, pr.from, { kind: pr.kind, stun: pr.stun, kb: pr.big ? 0.8 : 0.15 });
          this.emit('impact', { pr, x: pr.x, y: pr.y, z: pr.z }); continue;
        }
      } else if (pr.team === 'ally' && pr.tgt) { pr.dead = true; this.emit('impact', { pr, x: pr.x, y: pr.y, z: pr.z }); continue; }
      pr.x += pr.vx * dt; pr.z += pr.vz * dt;
      if (pr.team === 'foe') {
        if (Math.hypot(pr.x - this.p.x, pr.z - this.p.z) < T.hurtRadiusM + 0.35) {
          if (this.hurt(pr.dmg, pr.from, { debuff: pr.debuff })) { pr.dead = true; this.emit('impact', { pr, x: pr.x, y: pr.y, z: pr.z }); continue; }
        }
      }
      if (pr.t > pr.life || !walkable(this.L, pr.x, pr.z, 0.05) || (!pr.tgt && pr.team === 'ally' && pr.t * pr.speed > 9)) { pr.dead = true; this.emit('impact', { pr, x: pr.x, y: pr.y, z: pr.z }); }
    }
    if (this.shots.some(s => s.dead)) this.shots = this.shots.filter(s => !s.dead);

    for (const t of this.teles) {
      if (t.dead) continue;
      t.t += dt;
      if (t.follow && alive(t.follow) && t.t < t.dur * 0.6) { t.x = t.follow.x; t.z = t.follow.z; }
      if (t.t < t.dur) continue;
      t.dead = true;
      if (t.src?.tele === t) t.src.tele = null;
      this.emit('strike', { tele: t });
      if (t.dmg > 0 && inShape(t, this.p.x, this.p.z, -T.telegraphGraceM + T.hurtRadiusM * 0.5)) this.hurt(t.dmg, t.src, { debuff: t.debuff, why: t.why });
      else if (t.dmg > 0 && this.time - (this.p.rollAt ?? -9) < T.perfectDodgeMs / 1000 + 0.15 && inShape(t, this.p.x, this.p.z, 3)) this.dodged();
      if (t.pool) this.zones.push({ id: ++this.uid, x: t.x, z: t.z, r: t.r * 0.8, t: 3, dps: t.dmg * 0.3, team: 'foe', kind: t.pool, src: t.src });
      t.then?.();
    }
    if (this.teles.some(t => t.dead)) this.teles = this.teles.filter(t => !t.dead);

    for (const z of this.zones) {
      z.t -= dt; z.tick = (z.tick || 0) - dt;
      if (z.tick > 0) continue; z.tick = 0.5;
      if (z.team === 'ally') { for (const e of this.ents) if (hostile(e) && dist(e, z) < z.r + e.r) this.damage(e, z.dps * 0.5, this.p, { dot: true, fire: z.kind === 'fire', kind: 'fire' }); }
      else if (dist(this.p, z) < z.r) this.hurt(z.dps * 0.5, z.src, { dot: true, why: 'Stood in something unpleasant' });
    }
    if (this.zones.some(z => z.t <= 0)) this.zones = this.zones.filter(z => z.t > 0);
  },

  // ------------------------------------------------------------ movement helper
  steer(e, tx, tz, speed, dt, stop = 0) {
    e.navT = (e.navT || 0) - dt;
    if (e.navT <= 0 || !e.nav) { e.nav = route(this.L, e.x, e.z, tx, tz); e.navT = 0.3 + this.r() * 0.2; e.navDirect = e.nav.x === tx && e.nav.z === tz; }
    const w = e.navDirect ? { x: tx, z: tz } : e.nav;
    const dx = w.x - e.x, dz = w.z - e.z, d = Math.hypot(dx, dz);
    if (dist(e, { x: tx, z: tz }) <= stop || d < 0.05) { e.speed = 0; return true; }
    const st = Math.min(d, speed * dt);
    moveIn(this.L, e, dx / d * st, dz / d * st, Math.min(e.r, 0.8));
    e.yaw = turn(e.yaw, Math.atan2(dx, dz), 10 * dt); e.speed = speed;
    return false;
  },

  // ------------------------------------------------------------ mobs
  tokens(ranged) { let n = 0; for (const e of this.ents) if (e.token && alive(e) && !!e.ranged === ranged) n++; return n; },
  stepFoe(e, dt) {
    const p = this.p, d = e.def;
    e.stT += dt; e.cd -= dt; e.speed = 0;
    if (e.kx || e.kz) { moveIn(this.L, e, e.kx * dt, e.kz * dt, Math.min(e.r, 0.8)); const k = Math.exp(-10 * dt); e.kx *= k; e.kz *= k; if (Math.abs(e.kx) + Math.abs(e.kz) < 0.1) e.kx = e.kz = 0; }
    if (e.dot) { e.dot.t -= dt; e.dot.k = (e.dot.k || 0) - dt; if (e.dot.k <= 0) { e.dot.k = 1; this.damage(e, e.dot.dps, e.dot.src, { dot: true, kind: 'dot' }); } if (e.dot && e.dot.t <= 0) e.dot = null; if (e.dead) return; }
    for (const k of ['weakT', 'shieldT', 'conf', 'ground']) if (e[k] > 0) e[k] -= dt;
    if (d.fly) e.y += ((e.ground > 0 || e.stun > 0 ? 0 : 1.2) - e.y) * Math.min(1, dt * 6);
    if (this.shell) { const sd = dist(e, this.shell), m = this.shell.r + e.r; if (sd < m && e.ai !== 'turret') { const a = sd > 0.01 ? angleTo(this.shell, e) : 0; moveIn(this.L, e, Math.sin(a) * 12 * dt, Math.cos(a) * 12 * dt, 0.5); if (e.st === 'wind') this.cancelAtk(e); } }
    if (e.beaten || e.hold) return;
    if (e.stun > 0) { e.stun -= dt; return; }
    if (e.conf > 0) { if (!e.wander || e.stT > 1.5) { e.stT = 0; e.wander = clampIn(this.L, e.x + this.r.range(-4, 4), e.z + this.r.range(-4, 4)); } if (d.speed) this.steer(e, e.wander.x, e.wander.z, d.speed * 0.4, dt, 0.3); return; }
    if (p.dead) return;
    if (e.boss) return this.stepBoss(e, dt);

    // pick a victim: usually Carl, sometimes a nearby ally
    let tgt = p;
    if (e.lure && alive(e.lure) && e.lureT > 0) { e.lureT -= dt; tgt = e.lure; }
    const D = dist(e, tgt) - e.r, face = () => { e.yaw = turn(e.yaw, angleTo(e, tgt), 8 * dt); };

    if (e.st === 'wind') {
      if (e.stT < e.windT * 0.5 && !e.tele) face();
      if (e.stT >= e.windT) this.release(e, tgt);
      return;
    }
    if (e.st === 'dash') return this.stepDash(e, dt);
    if (e.st === 'rest') { if (e.stT > e.restT) { e.st = 'idle'; e.token = false; } return; }
    if (e.st === 'fuse') { this.steer(e, tgt.x, tgt.z, d.speed * 0.5, dt, 0.5); return; }

    const free = r => !F.tokens || this.tokens(r) < (r ? T.maxShooters : T.maxAttackers + (this.s.lvl > 4 ? 1 : 0) + (d.small ? 1 : 0));
    switch (e.ai) {
      case 'still': return;
      case 'turret':
        face();
        if (e.cd <= 0 && D < d.reach + 4) this.windup(e, 0.9, { shape: 'line', x: e.x, z: e.z, a: angleTo(e, tgt), r: d.reach + 4, w: 2.2 });
        return;
      case 'bomber':
        if (D < 1.6) { e.st = 'fuse'; e.stT = 0; this.emit('sfx', { n: 'fuse', e }); e.tele = this.tele({ shape: 'circle', x: e.x, z: e.z, r: 2.6, dur: 1.3, dmg: e.dmg, src: e, kind: 'pop', follow: e, then: () => { if (alive(e)) { e.dead = true; e.gone = true; e.hp = 0; this.emit('die', { e, kind: 'pop' }); } } }); }
        else this.steer(e, tgt.x, tgt.z, d.speed, dt);
        return;
      case 'ranged': case 'flyer': {
        const see = D < d.range + 2 && clear(this.L, e.x, e.z, tgt.x, tgt.z, 0.1);
        if (e.ground > 0) { if (D > 1.5) this.steer(e, tgt.x, tgt.z, 2, dt); return; }
        if (!see || D > d.range) this.steer(e, tgt.x, tgt.z, d.speed, dt);
        else {
          face();
          if (D < 4 && e.ai === 'ranged' && e.cd > 0.3) { const a = angleTo(tgt, e); moveIn(this.L, e, Math.sin(a) * d.speed * 0.6 * dt, Math.cos(a) * d.speed * 0.6 * dt, 0.5); e.speed = d.speed * 0.6; }
          else if (e.ai === 'flyer') { const a = angleTo(tgt, e) + 1.57 * (e.id % 2 ? 1 : -1); moveIn(this.L, e, Math.sin(a) * 2 * dt, Math.cos(a) * 2 * dt, 0.5); e.speed = 2; }
          if (e.cd <= 0 && free(true)) {
            e.ranged = true;
            if (d.shot === 'tongue') this.windup(e, 0.75, { shape: 'line', x: e.x, z: e.z, a: angleTo(e, tgt), r: d.range + 2, w: 1.4 });
            else this.windup(e, d.weak ? 1.0 : 0.7);
          }
        }
        return;
      }
      case 'charger':
        if (e.cd <= 0 && D > 3 && D < 9 && free(false) && clear(this.L, e.x, e.z, tgt.x, tgt.z, 0.4)) { e.dashNext = true; this.windup(e, 0.75, { shape: 'line', x: e.x, z: e.z, a: angleTo(e, tgt), r: D + 4, w: 1.6 + e.r, dmg: 0 }); return; }
      // falls through to melee
      default: {
        const reach = d.reach * 0.7;
        if (D > reach) {
          // circle a little while others attack
          if (!free(false) && D < 4) { const a = angleTo(tgt, e) + (e.id % 2 ? 0.6 : -0.6); this.steer(e, tgt.x + Math.sin(a) * 3.5, tgt.z + Math.cos(a) * 3.5, d.speed * 0.5, dt, 0.3); }
          else this.steer(e, tgt.x, tgt.z, d.speed, dt);
        } else {
          face();
          if (e.cd <= 0 && d.dmg > 0 && free(false)) {
            e.ranged = false; e.dashNext = false;
            const brute = e.ai === 'brute';
            this.windup(e, brute ? 0.95 : d.small ? 0.5 : T.foeWindupS, brute ? { shape: 'circle', x: e.x + Math.sin(e.yaw) * 1.8, z: e.z + Math.cos(e.yaw) * 1.8, r: 2.4 } : { shape: 'cone', x: e.x, z: e.z, a: angleTo(e, tgt), r: reach + e.r + 1.1, arc: 2.2 });
          }
        }
      }
    }
  },
  windup(e, t, shape) {
    e.st = 'wind'; e.stT = 0; e.windT = t; e.token = !e.boss;
    if (shape) { e.yaw = shape.a ?? e.yaw; e.tele = this.tele({ dur: t, dmg: e.dmg, src: e, kind: e.ai, ...shape }); }
    this.emit('anim', { e, a: 'windup', dur: t }); this.emit('windup', { e, dur: t });
  },
  release(e, tgt) {
    const d = e.def; e.st = 'rest'; e.stT = 0; e.restT = 0.4; e.token = false; e.cd = T.foeRecoverS + (d.small ? 0.1 : 0) + this.r() * 0.8;
    this.emit('anim', { e, a: e.ranged ? 'throw' : 'slam', dur: 0.5 });
    if (e.dashNext) { e.dashNext = false; e.st = 'dash'; e.dashLeft = 0.5; e.dashV = 18; e.dashHit = false; return; }
    if (!e.ranged && tgt !== this.p && dist(e, tgt) < 3) this.hurtAlly(tgt, e.dmg);
    if (e.ranged) {
      e.cd += 1;
      const k = d.shot;
      if (k === 'tongue') return;
      if (k === 'lava' || k === 'bomb' || k === 'acid') this.lob({ from: e, team: 'foe', kind: k, x: tgt.x, z: tgt.z, r: 2.2, dmg: e.dmg * 1.2, t: 0.85 });
      else if (k === 'psi') this.tele({ shape: 'circle', x: tgt.x, z: tgt.z, r: 2.2, dur: 0.9, dmg: e.dmg, src: e, kind: 'psi' });
      else this.shoot({ from: e, team: 'foe', kind: k, x: tgt.x, z: tgt.z, speed: 13, dmg: e.dmg });
      if (k === 'lava') this.teles[this.teles.length - 1].pool = 'lava';
    }
  },
  stepDash(e, dt) {
    e.dashLeft -= dt; const v = e.dashV * dt;
    const hitWall = moveIn(this.L, e, Math.sin(e.yaw) * v, Math.cos(e.yaw) * v, Math.min(e.r, 1.2)); e.speed = e.dashV;
    if (!e.dashHit && dist(e, this.p) < e.r + 0.7) { e.dashHit = true; this.hurt(e.dmg * 1.2, e); }
    let crash = hitWall;
    if (e.kind === 'swineball' && this.wedge && dist(e, this.wedge) < e.r + 2.5) crash = 'wedge';
    if (crash || e.dashLeft <= 0) {
      e.st = 'rest'; e.stT = 0; e.restT = e.boss ? 0.8 : 0.6;
      if (e.boss) {
        if (e.kind === 'swineball') { if (crash === 'wedge') { this.expose(e, 5); e.restT = 5; this.emit('fx', { n: 'crash', x: e.x, z: e.z }); this.shake(0.7); } else if (crash) { this.expose(e, 1.8); e.restT = 1.8; this.shake(0.4); this.emit('fx', { n: 'crash', x: e.x, z: e.z }); } }
        else { const t = e.def.small ? 2 : 3; this.expose(e, t); e.restT = t; this.emit('fx', { n: 'crash', x: e.x, z: e.z }); this.shake(0.4); }
      }
    }
  },

  // ------------------------------------------------------------ bosses
  expose(e, t) { if (this.goal) this.goal.exposed = true; e.weakT = t; this.emit('weak', { e, dur: t }); },
  stepBoss(e, dt) {
    const p = this.p, d = e.def, D = dist(e, p) - e.r, rage = e.hp < e.max * 0.5 ? 0.8 : 1;
    if (e.st === 'wind') { if (e.stT >= e.windT) { e.st = 'rest'; e.stT = 0; e.restT = e.restT || 0.8; this.emit('anim', { e, a: 'slam', dur: 0.7 }); const f = e.after; e.after = null; f?.(); } return; }
    if (e.st === 'dash') return this.stepDash(e, dt);
    if (e.st === 'rest') { if (e.stT > e.restT) { e.st = 'idle'; e.restT = 0; } return; }
    e.yaw = turn(e.yaw, angleTo(e, p), 5 * dt);
    if (e.cd > 0) { if (D > d.reach && e.kind !== 'swineball') this.steer(e, p.x, p.z, d.speed, dt); return; }
    let mv = d.moves[e.move % d.moves.length];
    if ((mv === 'slam' || mv === 'sweep') && D > d.reach + 2) { if (e.stT < 2.5) { this.steer(e, p.x, p.z, d.speed * 1.3, dt); return; } e.move++; mv = d.moves.find(m => m !== 'slam' && m !== 'sweep'); }
    else e.move++;
    e.cd = 1.0 * rage; e.restT = 0.7;
    const a = angleTo(e, p), W = 1.0 * (rage < 1 ? 0.85 : 1), why = `Killed by ${d.name}`;
    const T_ = o => this.tele({ dmg: e.dmg, src: e, why, kind: mv, ...o });
    this.emit('bossmove', { e, mv });
    switch (mv) {
      case 'slam': this.windup(e, W, { shape: 'circle', x: e.x + Math.sin(a) * (e.r + 1.5), z: e.z + Math.cos(a) * (e.r + 1.5), r: 3.6, dmg: e.dmg * 1.4, why, kind: 'slam' }); break;
      case 'sweep': this.windup(e, W, { shape: 'cone', x: e.x, z: e.z, a, r: e.r + 5, arc: 2.4, why, kind: 'sweep' }); break;
      case 'quake': this.windup(e, W * 1.2, { shape: 'circle', x: e.x, z: e.z, r: e.r + 5, dmg: e.dmg * 1.2, why, kind: 'quake' }); break;
      case 'nova': this.windup(e, W * 1.3, { shape: 'ring', x: e.x, z: e.z, r: 13, inner: e.r + 3, why, kind: 'nova' }); break;
      case 'charge': case 'roll': {
        const len = mv === 'roll' ? 40 : Math.min(22, D + 8);
        this.windup(e, W * (mv === 'roll' ? 1.1 : 0.9), { shape: 'line', x: e.x, z: e.z, a, r: len, w: e.r * 2 + 0.6, dmg: 0, kind: mv });
        e.after = () => { e.st = 'dash'; e.dashV = mv === 'roll' ? 20 : 22; e.dashLeft = len / e.dashV; e.dashHit = false; };
        break;
      }
      case 'summon':
        this.windup(e, 1.6); this.emit('anim', { e, a: 'roar', dur: 1.6 });
        if (d.weakOn === 'summon') this.expose(e, 3.2);
        e.after = () => { const n = this.foes().filter(f => f.add).length; for (let i = 0; i < Math.min(3, 5 - n); i++) { const b = a + (i - 1) * 0.8; this.spawnFoe(d.adds, e.x + Math.sin(b) * (e.r + 1.5), e.z + Math.cos(b) * (e.r + 1.5), { add: true, hpK: 0.7 }); } };
        e.restT = 1.6; break;
      case 'spew': case 'plates': case 'frenzy': {
        this.windup(e, W * 0.8);
        const n = mv === 'frenzy' ? 5 : 4;
        for (let i = 0; i < n; i++) {
          const q = i ? clampIn(this.L, p.x + this.r.range(-5, 5), p.z + this.r.range(-5, 5)) : p;
          T_({ shape: 'circle', x: q.x, z: q.z, r: 2.4, dur: 1.1 + i * 0.18, pool: mv === 'spew' ? 'acid' : null, dmg: e.dmg * 0.9 });
          if (mv === 'plates') this.shots.push({ id: ++this.uid, lob: true, fx: true, kind: 'plate', team: 'foe', from: e, sx: e.x, sz: e.z, x: e.x, y: 2, z: e.z, tx: q.x, tz: q.z, t: 0, dur: 1.1 + i * 0.18 });
        }
        break;
      }
      case 'barrage':
        this.windup(e, W);
        for (let i = -1; i <= 1; i++) T_({ shape: 'line', x: e.x, z: e.z, a: a + i * 0.6, r: 18, w: 2.6, dur: 1.1 + Math.abs(i) * 0.3 });
        for (let i = 0; i < 4; i++) T_({ shape: 'line', x: e.x, z: e.z, a: a + 0.3 + i * TAU / 4 + 1.2, r: 18, w: 2.6, dur: 1.7 });
        e.after = () => { this.expose(e, 3.5); }; e.restT = 3.5; break;
    }
  },

  // ------------------------------------------------------------ companions
  addAlly(look, x, z, o = {}) {
    const c = S.curve(this.s.lvl), mob = MOBS[look];
    const p = clampIn(this.L, x, z, 0.6);
    const ranged = look === 'yolanda';
    return this.ent({ kind: look, look: mob ? mob.look : look, def: mob || {}, team: 'ally', ally: true, x: p.x, z: p.z, r: 0.45, hp: c.hp, max: c.hp, dmg: c.hit * T.allyPower * (o.zombie ? 1.3 : 1), cd: 1, ranged, slot: this.ents.filter(e => e.ally).length, ...o });
  },
  hurtAlly(a, n) {
    if (!a.ally && a !== this.donut) return;
    a.hp -= n * (a === this.donut ? 0.5 : 1); this.emit('hit', { e: a, n: Math.round(n), kind: 'ally' });
    if (a.hp <= 0) { if (a.zombie) { a.dead = true; a.deadT = 0; this.emit('die', { e: a }); } else { a.hp = 1; a.down = 6; } }
  },
  stepAlly(e, dt) {
    const p = this.p; e.speed = 0; e.cd -= dt;
    if (e.life !== undefined && (e.life -= dt) <= 0) { e.dead = true; e.deadT = 0; this.emit('die', { e }); return; }
    if (e.down > 0) { e.down -= dt; if (e.down <= 0) e.hp = e.max * 0.6; return; }
    const f = this.mode === 'play' ? this.nearestFoe(e, 16) : null;
    if (f && !f.hold && dist(f, p) < 20) {
      const reach = e.ranged ? 10 : f.r + 1.3, D = dist(e, f);
      if (D > reach) this.steer(e, f.x, f.z, 6.5, dt);
      else {
        e.yaw = turn(e.yaw, angleTo(e, f), 10 * dt);
        if (e.cd <= 0) {
          e.cd = 1.1 + this.r() * 0.6;
          this.emit('anim', { e, a: e.ranged ? 'shoot' : 'slash', dur: 0.5 });
          if (e.ranged) this.shoot({ from: e, team: 'ally', kind: 'arrow', tgt: f, speed: 30, dmg: e.dmg });
          else { this.damage(f, e.dmg, e, { kind: 'ally', kb: 0.3 }); if (!f.boss && this.r() < 0.25) { f.lure = e; f.lureT = 3; } }
        }
      }
      return;
    }
    const a = p.yaw + Math.PI + (e.slot % 2 ? 0.9 : -0.9) + Math.floor(e.slot / 2) * 0.5 * (e.slot % 2 ? 1 : -1), r = 2.2 + Math.floor(e.slot / 2) * 1.2;
    const q = clampIn(this.L, p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, 0.5);
    const D = dist(e, q);
    if (D > 25) { e.x = q.x; e.z = q.z; }
    else if (D > 1.2) this.steer(e, q.x, q.z, clamp(D * 2, 2.5, 8), dt, 0.8);
  },
  stepDonut(e, dt) {
    const p = this.p; e.speed = 0; e.cd -= dt;
    e.mana = Math.min(e.maxMana, e.mana + dt * (0.8 + e.maxMana * 0.04));
    if (e.hidden || this.donutMode === 'none') return;
    const m = this.donutMode;
    if (m === 'perch' || m === 'carry' || this.ride) { e.x = p.x; e.z = p.z; e.yaw = p.yaw; e.perch = true; }
    else e.perch = false;
    if (e.down > 0) { e.down -= dt; if (e.down <= 0) e.hp = e.max; return; }
    e.hp = Math.min(e.max, e.hp + e.max * 0.03 * dt);
    const awake = S.has(this.s, 'awake') || S.knows(this.s, 'missile');
    const f = awake && this.mode === 'play' && !this.ride ? this.nearestFoe(p, 16) : null;
    if (f && !f.hold && S.knows(this.s, 'missile')) {
      if (!e.perch) {
        e.yaw = turn(e.yaw, angleTo(e, f), 10 * dt);
        const D = dist(e, p);
        if (D > 5) this.steer(e, p.x, p.z, 8, dt, 2.5);
        else if (e.mana < 3 && dist(e, f) > f.r + 1 && !f.boss) this.steer(e, f.x, f.z, 8, dt);
      }
      if (e.cd <= 0 && clear(this.L, e.x, e.z, f.x, f.z, 0.05)) {
        if (e.mana >= 3 || this.quick) {
          e.mana = Math.max(0, e.mana - 1.5); e.cd = 1.8;
          this.shoot({ from: e, team: 'ally', kind: 'missile', tgt: f, speed: 24, dmg: this.DD.bolt * 0.7 * T.donutPower });
          this.emit('anim', { e, a: 'slash', dur: 0.4 });
        } else if (dist(e, f) < f.r + 1.6) { e.cd = 0.9; this.damage(f, this.DD.claw, e, { kind: 'claw', kb: 0.4 }); this.emit('anim', { e, a: 'slash', dur: 0.4 }); }
      }
      return;
    }
    if (e.perch || m === 'stay' || m === 'blob' || m === 'down') return;
    let tx, tz;
    const g = m === 'lead' && this.goalPoint();
    if (g) { const w = route(this.L, p.x, p.z, g.x, g.z), a = angleTo(p, w), k = Math.min(5, dist(p, w)); tx = p.x + Math.sin(a) * k; tz = p.z + Math.cos(a) * k; }
    else { const a = p.yaw + 2.2; tx = p.x + Math.sin(a) * 1.5; tz = p.z + Math.cos(a) * 1.5; }
    const q = clampIn(this.L, tx, tz, 0.4), D = dist(e, q);
    if (D > 22) { e.x = q.x; e.z = q.z; return; }
    if (D > (e.moving ? 0.4 : 1.6)) { e.moving = !this.steer(e, q.x, q.z, clamp(D * 2.2, 2, 9), dt, 0.3); }
    else { e.moving = false; e.yaw = turn(e.yaw, angleTo(e, p), 4 * dt); }
  },
};
