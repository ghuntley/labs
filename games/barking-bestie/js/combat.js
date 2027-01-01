// Arena combat, mixed into Game. Player health is stored as a fraction so that
// switching between Bite/Grit and Power/Toughness never changes how hurt you are.
import { T, E, SW } from './tuning.js';
import * as C from './content.js';
import { bossInfo } from './bosses.js';
import { Game, B, zoneStat, mobStat, zoneKibble, zoneForBoss, TAG } from './sim.js';
import { clamp, cap, hash } from './util.js';

const P = Game.prototype;
const ELITE = { hp: 1.1, atk: 1.2, def: 1.1, rate: 1 };
const FURS = [['#d9822b', '#7a3a10'], ['#8a8f9a', '#3e4250'], ['#3a3440', '#15121a'], ['#efe6d8', '#8a7060'], ['#b8452e', '#5a160c'], ['#6a4a8a', '#2a1840'], ['#c8a070', '#6a4a28'], ['#4a7a6a', '#1a3a30']];

export function bossLook(n) {
  const b = bossInfo(n), [fur, dark] = FURS[Math.floor(hash(n * 7) * FURS.length)];
  const pats = ['tabby', 'plain', 'tux', 'spots', 'calico', 'point', 'tiger'];
  const look = { fur, dark, light: '#f6ead6', pat: pats[Math.floor(hash(n * 13) * (n > 40 ? 7 : 6))], horns: n < 6 ? 1 : n < 30 ? 2 : 3, big: true, prop: b.prop, eyes: ['#ffd23f', '#ff4a3a', '#7dff6a', '#6ae8ff', '#ff6ae0'][n % 5] };
  if (b.prop === 'wisp' || b.prop === 'cucumber' || b.prop === 'orb') look.thing = b.prop;
  if (b.prop === 'fuzz') { look.pat = 'fuzz'; look.fat = true; look.prop = ''; }
  if (b.prop === 'wings') { look.wings = true; look.prop = ''; }
  if (b.prop === 'horns') { look.horns = 3; look.prop = ''; }
  if (hash(n * 3) < 0.35) look.fat = true;
  if (n > 50 && hash(n) < 0.4) look.wings = true;
  if (n === 100) Object.assign(look, { fur: '#c02a4a', dark: '#4a0a1a', prop: 'crown', wings: true });
  return look;
}

Object.assign(P, {
  // ------------------------------------------------------------ setup
  myStats() {
    const a = this.a, st = this.st;
    let atk, def, hp;
    if (a.mode === 'boss') { atk = st.bite; def = st.grit; hp = st.bite * E.dogHpMult * st.hpMult; }
    else { atk = st.power; def = st.tough; hp = st.tough * E.huntHpMult * st.hpMult; }
    if (a.buffs.puff > 0) def *= 1.5;
    return { atk, def, hp: cap(hp) };
  },
  enter(mode) {
    const a = this.a;
    if (a.mode === 'hunt' || a.mode === 'tower') a.back = a.mode;
    a.mode = mode; a.foe = null; a.wait = 0.5; a.ko = 0; a.buf = -1; a.queue.length = 0; a.sliver = true; a.lastHit = null;
    a.hp = Math.max(a.hp, mode === 'hunt' ? a.hp : 1);
    this.emit('mode', { mode });
  },
  leave() { const a = this.a; a.chain = false; a.raid = null; const to = a.back === 'tower' && this.has('tower') ? 'tower' : 'hunt'; a.mode = to; a.foe = null; a.wait = 0.8; a.buf = -1; a.queue.length = 0; this.emit('mode', { mode: to }); },
  setZone(z) {
    if (!this.zoneOpen(z)) return false;
    this.s.zone = z; this.a.mode = 'hunt'; this.a.back = 'hunt'; this.a.chain = false; this.a.raid = null; this.enter('hunt'); this.a.hp = Math.max(this.a.hp, 0.5);
    return true;
  },
  fightBoss(chain = false) {
    if (this.s.boss >= E.maxBoss || this.a.mode === 'boss') return false;
    if (this.dirty) this.calc();
    this.enter('boss'); this.a.chain = chain; this.a.auto = chain; return true;
  },
  rest() { this.enter('rest'); this.a.back = 'hunt'; },

  mobStats(z, role, elite) {
    const S = mobStat(z), R = elite ? ELITE : C.ROLES[role], k = elite && z === 0 ? 0.8 : 1;
    return { atk: S * 0.75 * R.atk * k, def: S * 0.7 * R.def * k, hp: S * 3.2 * (1 + E.mobSoak * Math.min(z, 6) * 1.5) * R.hp * (elite ? 2 : 1), rate: T.enemyAttackSec * R.rate };
  },
  zoneOdds(z) { const f = this.mobStats(z, C.ZONES[z].elite.role, true); return this.odds(this.st.power, this.st.tough, this.st.tough * E.huntHpMult * this.st.hpMult, f, f.rate); },
  fiendStats(i) { const S = mobStat(C.FIENDS[i].zone + E.fiendEdge); return { atk: S * 0.95, def: S * 0.8, hp: S * 40, rate: 1.6 }; },
  fiendOdds(i) { const f = this.fiendStats(i); return this.odds(this.st.power, this.st.tough, this.st.tough * E.huntHpMult * this.st.hpMult, f, f.rate) / (C.FIENDS[i].mech === 'lives' ? 2 : 1.2); },
  fightFiend(i) { if (!this.fiendOpen(i) || this.s.fiendCd[i] > 0) return false; this.enter('fiend'); this.a.fiend = i; this.a.chain = false; return true; },
  towerStats(f) { const S = mobStat(3) * 1.07 ** f; return { atk: S * 0.75, def: S * 0.7, hp: S * 5.5, rate: 1.5 }; },
  enterTower(f) {
    if (!this.has('tower')) return false;
    this.s.tower = clamp(Math.floor(f ?? this.bestFloor()), 0, Math.max(0, this.s.towerBest));
    this.a.mode = 'tower'; this.a.back = 'tower'; this.a.chain = false; this.a.raid = null; this.enter('tower'); this.a.floorKills = 0; this.a.hp = 1; return true;
  },
  bestFloor() { const f = Math.floor(Math.log(Math.max(1, Math.min(this.st.power, this.st.tough) / mobStat(3) / 1.2)) / Math.log(1.07)); return clamp(f, 0, 5000); },
  joinRaid(raid) { this.enter('raid'); this.a.raid = raid; this.a.chain = false; this.spawn(); },

  spawn() {
    const a = this.a, s = this.s; let f;
    a.sliver = true; a.queue.length = 0;
    if (a.mode === 'boss') {
      const n = s.boss + 1, b = bossInfo(n), st = this.bossStat(n);
      f = { kind: 'boss', n, name: b.name, taunt: b.taunt, look: bossLook(n), role: 'bruiser', ...st, rate: T.enemyAttackSec, heavy: T.heavyEveryHits };
    } else if (a.mode === 'fiend') {
      const F = C.FIENDS[a.fiend];
      f = { kind: 'fiend', i: a.fiend, name: F.name, taunt: F.intro, look: F.look, role: F.look.role, ...this.fiendStats(a.fiend), heavy: 3, mech: F.mech, lives: F.mech === 'lives' ? 2 : 0 };
      if (F.mech === 'shield') f.shield = f.shieldMax = f.hp * 0.35;
    } else if (a.mode === 'tower') {
      const z = Math.floor(this.r() * C.ZONES.length), mb = C.ZONES[z].mobs[Math.floor(this.r() * 4)];
      f = { kind: 'tower', name: `${mb.name} · Fl. ${s.tower}`, look: mb, role: mb.role, ...this.towerStats(s.tower), heavy: 5 };
    } else if (a.mode === 'raid') {
      const S = Math.max(10, this.st.power);
      f = { kind: 'raid', name: C.RAIDS[a.raid.k % C.RAIDS.length], look: { fur: ['#7a3a8a', '#c8c0d0', '#d04a6a', '#3a6a9a', '#8a8a70'][a.raid.k % 5], dark: '#1a1020', light: '#f0e0e0', horns: 3, wings: true, big: true, fat: true, pat: 'tiger', eyes: '#ffef5a', prop: 'crown' }, role: 'bruiser', atk: this.st.tough * 0.45, def: S * 0.5, hp: 1, rate: 1.8, heavy: 3 };
    } else {
      if (!this.has('hunt')) { // before the hunt opens, strays wander in for show and a little kibble
        const mb = C.ZONES[0].mobs[0];
        f = { kind: 'stray', name: 'Stray ' + mb.name, look: mb, role: 'swarm', atk: 4, def: 4, hp: 50, rate: 2.2, heavy: T.heavyEveryHits };
      } else {
        const Z = C.ZONES[s.zone], elite = this.r() < T.eliteChance || (SW.pity && (a.dry || 0) >= 7) || (!s.n.elites && s.n.kills >= 2);
        a.dry = elite ? 0 : (a.dry || 0) + 1;
        const mb = elite ? Z.elite : Z.mobs[Math.floor(this.r() * 4)];
        f = { kind: 'mob', z: s.zone, elite, name: mb.name, look: mb, role: mb.role, ...this.mobStats(s.zone, mb.role, elite), heavy: mb.role === 'sneak' ? 3 : elite ? 3 : 5 };
      }
    }
    f.max = f.hp; f.t = T.enemyFirstAttackSec; f.hits = 0; f.wind = 0; f.windMax = T.telegraphMs / 1000; f.age = 0; f.stun = 0;
    if (f.kind === 'fiend' || f.kind === 'boss') f.windMax *= 0.95;
    a.foe = f; a.atkT = Math.min(a.atkT, 0.45);
    this.emit('spawn', { kind: f.kind, name: f.name, taunt: f.taunt, elite: f.elite });
  },

  // ------------------------------------------------------------ per tick
  arena(dt) {
    const a = this.a, s = this.s;
    a.clock += dt; a.idle += dt;
    a.gcd -= dt; a.barkCd -= dt; a.dodgeCd -= dt; a.inv -= dt;
    for (let i = 0; i < a.cd.length; i++) if (a.cd[i] > 0) a.cd[i] = Math.max(0, a.cd[i] - dt * (a.frenzy > 0 ? 2 : 1));
    for (const k of ['puff', 'howl', 'hex']) if (a.buffs[k] > 0) a.buffs[k] = Math.max(0, a.buffs[k] - dt);
    if (a.comboT > 0) { a.comboT -= dt; if (a.comboT <= 0) a.combo = 0; }
    if (a.frenzy > 0) {
      const before = a.frenzy; a.frenzy -= dt;
      if (before > T.frenzyWarnSec && a.frenzy <= T.frenzyWarnSec) this.emit('frenzyEnd');
      if (a.frenzy <= 0) { a.frenzy = 0; this.emit('frenzyOver'); }
    }
    if (a.buf >= 0) { a.bufT -= dt; if (a.bufT < 0) a.buf = -1; else if (this.ready(a.buf)) { const i = a.buf; a.buf = -1; this.useSkill(i); } }
    if (a.ko > 0) { a.ko -= dt; a.hp = Math.min(1, a.hp + dt / T.knockOutSec); if (a.ko <= 0) { a.ko = 0; a.hp = 1; } return; }
    const regen = (a.mode === 'rest' || !a.foe ? (a.mode === 'rest' ? T.restRegenPctPerSec : T.regenPctPerSec * 3) : T.regenPctPerSec) * (1 + this.m.regen) * (a.buffs.hex > 0 ? 0.3 : 1);
    a.hp = Math.min(1, a.hp + regen * dt);
    if (a.mode === 'rest') return;
    if (!a.foe) { a.wait -= dt * (a.frenzy > 0 ? 3 : 1); if (a.wait <= 0) this.spawn(); return; }
    const f = a.foe; f.age += dt;

    // queued multi-hits
    if (a.queue.length) { for (const q of a.queue) q.t -= dt; while (a.queue.length && a.queue[0].t <= 0 && a.foe) { const q = a.queue.shift(); this.strike(q.k, q); } if (!a.foe) return; }

    if (f.kind === 'raid') {
      if (!a.raid || a.raid.over) { this.leave(); return; }
      f.hp = a.raid.hp; f.max = a.raid.max;
    }
    if (f.mech === 'regen') f.hp = Math.min(f.max, f.hp + f.max * 0.015 * dt);

    a.atkT -= dt * (a.frenzy > 0 ? T.frenzySpeedMult : 1);
    if (a.atkT <= 0) { a.atkT += T.autoAttackSec; if (a.atkT < 0) a.atkT = T.autoAttackSec; this.strike(1, { src: 'auto' }); if (!a.foe) return; }
    if (s.auto.skills) this.autoSkills();
    if (!a.foe) return;

    // enemy turn
    if (a.lastHit) { a.lastHit.t -= dt; if (a.lastHit.t <= 0) { const h = a.lastHit; a.lastHit = null; this.hurt(h.k, true); if (!a.foe) return; } }
    if (f.stun > 0) { f.stun -= dt; return; }
    if (f.wind > 0) {
      f.wind -= dt;
      if (f.wind <= 0) {
        f.wind = 0; f.t = f.rate * (f.enraged ? 0.55 : 1);
        // Hold the impact briefly so a slightly late dodge still counts.
        if (SW.buffer && a.idle < 20) a.lastHit = { t: T.dodgeGraceMs / 1000, k: T.heavyMult };
        else this.hurt(T.heavyMult, true);
      }
      return;
    }
    f.t -= dt;
    if (f.t <= 0) {
      f.hits++;
      if (f.hits % f.heavy === 0 || f.again) { f.again = false; f.wind = f.windMax; f.heavies = (f.heavies || 0) + 1; this.emit('windup', { dur: f.windMax }); }
      else { f.t = f.rate * (f.enraged ? 0.55 : 1); this.hurt(1, false); }
    }
  },

  autoSkills() {
    const a = this.a, f = a.foe; if (a.gcd > 0 || !f) return;
    const tough = f.kind !== 'mob' && f.kind !== 'stray' && f.kind !== 'tower' || f.elite || f.hp > this.myStats().atk * 3;
    for (let i = C.SKILLS.length - 1; i >= 0; i--) {
      if (!this.hasSkill(i) || a.cd[i] > 0) continue;
      const k = C.SKILLS[i];
      if (k.kind === 'heal') { if (a.hp < 0.55) return this.useSkill(i, true); continue; }
      if (!tough && k.cd > 8) continue;
      if (k.kind === 'charge' && a.buffs.charge) continue;
      return this.useSkill(i, true);
    }
  },

  ready(i) { return this.hasSkill(i) && this.a.cd[i] <= 0 && this.a.gcd <= 0 && !!this.a.foe && !this.a.ko; },
  press(i) {
    const a = this.a; a.idle = 0;
    if (!this.hasSkill(i)) { this.emit('deny', { why: 'Not learned yet', i }); return false; }
    if (this.ready(i)) return this.useSkill(i);
    const wait = Math.max(a.cd[i], a.gcd, a.foe ? 0 : a.wait);
    if (SW.buffer && !a.ko && a.mode !== 'rest' && wait <= T.skillBufferMs / 1000) { a.buf = i; a.bufT = T.skillBufferMs / 1000 + 0.05; return true; }
    this.emit('deny', { why: a.foe ? `${C.SKILLS[i].name} is recharging` : 'Nothing to hit', i });
    return false;
  },
  useSkill(i, auto) {
    const a = this.a, k = C.SKILLS[i];
    a.cd[i] = k.cd * (1 - this.st.cdr); a.gcd = T.globalCooldownSec;
    if (!auto) this.hype(T.hypePerSkill);
    this.emit('skillUse', { i, id: k.id, auto: !!auto });
    switch (k.kind) {
      case 'hit': {
        let m = k.mult; if (k.id === 'flip') m += this.s.best * 0.05;
        if (k.hits) { this.strike(m, { src: k.id, pierce: k.pierce }); for (let h = 1; h < k.hits; h++) a.queue.push({ t: h * 0.09, k: m, src: k.id }); }
        else this.strike(m, { src: k.id, pierce: k.pierce, big: m > 5 });
        break;
      }
      case 'buff': a.buffs[k.id] = k.dur; break;
      case 'heal': a.hp = Math.min(1, a.hp + k.heal); this.emit('heal', { v: k.heal }); break;
      case 'charge': a.buffs.charge = 1; break;
    }
    return true;
  },
  bark() {
    const a = this.a; a.idle = 0;
    if (a.barkCd > 0) return false;
    a.barkCd = T.barkCooldownMs / 1000;
    if (!a.foe || a.ko) { this.emit('woof'); return false; }
    a.combo = Math.min(T.comboCap, a.combo + 1); a.comboT = T.comboWindowMs / 1000;
    this.s.n.barks++;
    this.hype(T.hypePerBark);
    this.strike(T.barkMult * (1 + a.combo * T.comboStepPct) * (1 + this.m.bark), { src: 'bark' });
    return true;
  },
  hype(v) { const a = this.a; if (a.frenzy > 0) return; const was = a.hype; a.hype = Math.min(T.hypeMax, a.hype + v * (1 + this.m.hype)); if (was < T.hypeMax && a.hype >= T.hypeMax) this.emit('hypeFull'); },
  frenzy() {
    const a = this.a; if (a.hype < T.hypeMax || a.frenzy > 0) { this.emit('deny', { why: a.frenzy > 0 ? 'Already frenzied' : 'Hype is not full yet' }); return false; }
    a.hype = 0; a.frenzy = T.frenzySec * (1 + this.m.frenzy); a.frenzyMax = a.frenzy; this.s.n.frenzies++; this.emit('frenzy'); return true;
  },
  dodge() {
    const a = this.a, f = a.foe; a.idle = 0;
    if (a.ko) return false;
    if (f && (f.wind > 0 || a.lastHit)) {
      const perfect = !!a.lastHit || f.wind <= T.perfectDodgeMs / 1000;
      f.wind = 0; a.lastHit = null; f.t = f.rate; a.dodgeCd = 0.2;
      this.s.n.dodges++;
      if (f.mech === 'beat' && f.heavies % 2 === 1) { f.again = true; f.t = 0.5; }
      this.hype(perfect ? T.hypePerPerfect : T.hypePerDodge);
      this.emit('dodge', { perfect });
      if (perfect) { this.s.n.perfects++; f.stun = 0.8; this.strike(T.perfectCounterMult, { src: 'counter', pierce: 0.5, big: true }); }
      return true;
    }
    if (a.dodgeCd > 0) return false;
    a.dodgeCd = T.dodgeCooldownMs / 1000; this.emit('hop'); return false;
  },

  strike(k, o = {}) {
    const a = this.a, f = a.foe; if (!f) return 0;
    const me = this.myStats();
    let m = k * (a.buffs.howl > 0 ? 1.5 : 1) * (a.frenzy > 0 ? T.frenzyDamageMult : 1);
    if (a.buffs.charge && o.src !== 'bark') { m *= 3; a.buffs.charge = 0; o = { ...o, big: true }; }
    const crit = this.r() < this.st.crit; if (crit) m *= 2;
    let d = this.dmg(me.atk, f.def * (1 - (o.pierce || 0)), m) * (0.95 + this.r() * 0.1);
    if (f.kind === 'raid') {
      const units = (d / (me.atk || 1));
      a.raid.hit?.(units, o.src);
      this.emit('hit', { d, crit, src: o.src, big: !!o.big });
      return d;
    }
    if (f.shield > 0) {
      const sd = d * (o.pierce ? 4 : 1); const used = Math.min(f.shield, sd); f.shield -= used; d = Math.max(0, (sd - used) / (o.pierce ? 4 : 1)) + d * 0.1;
      if (f.shield <= 0) this.emit('shieldBreak');
      this.emit('hit', { d: used + d, crit, src: o.src, big: !!o.big, shield: true });
    } else this.emit('hit', { d, crit, src: o.src, big: !!o.big });
    f.hp -= d;
    if (f.mech === 'frenzy' && !f.enraged && f.hp < f.max / 2) { f.enraged = true; this.emit('enrage', { text: 'IT IS 3 A.M.!' }); }
    if (f.hp <= 0) {
      if (f.lives > 0) { f.lives--; f.hp = f.max * 0.6; f.atk *= 1.15; f.rate *= 0.8; f.wind = 0; a.lastHit = null; this.emit('enrage', { text: f.lives ? 'Another life! She has more.' : 'Her final life!' }); return d; }
      this.kill(f);
    }
    return d;
  },

  hurt(k, heavy) {
    const a = this.a, f = a.foe; if (!f) return;
    if (SW.mercy && a.inv > 0 && !heavy) return;
    const me = this.myStats();
    let d = this.dmg(f.atk, me.def, k) / me.hp;
    if (a.frenzy > 0) d *= 0.5;
    if (f.kind === 'stray') d = Math.min(d, 0.02);
    if (heavy) {
      if (f.role === 'caster') a.buffs.hex = 5;
      if (f.mech === 'audit' && f.heavies % 3 === 0) { this.s.kibble *= 0.95; this.emit('taunt', { text: 'Audited! −5% kibble' }); }
      if (f.mech === 'knock') { a.buffs.puff = a.buffs.howl = a.buffs.charge = 0; this.emit('taunt', { text: '*sweeps your buffs off the table*' }); }
      if (f.mech === 'beat' && f.heavies % 2 === 1) { f.again = true; f.t = 0.45; }
      if (SW.mercy) a.inv = T.mercyInvulnMs / 1000;
    }
    if (SW.lastSliver && a.sliver && d >= a.hp && a.hp > T.lastSliverPct) { a.sliver = false; d = a.hp - 0.02; this.emit('sliver'); }
    a.hp -= d;
    this.emit('hurt', { d: d * me.hp, frac: d, heavy });
    if (a.hp <= 0) this.knockedOut(f);
  },
  knockedOut(f) {
    const a = this.a; a.hp = 0; a.ko = T.knockOutSec; a.foe = null; a.buf = -1; a.queue.length = 0; a.lastHit = null; a.buffs.puff = a.buffs.howl = a.buffs.hex = 0;
    this.s.n.deaths++;
    const why = f.kind === 'boss' ? 'Train more, or Re-pup for a bigger WOOF.' : f.kind === 'fiend' ? 'Level your gear or dodge the heavy hits.' : f.kind === 'mob' ? 'Try an easier zone or upgrade your gear.' : '';
    this.emit('ko', { name: f.name, kind: f.kind, why });
    if (f.kind === 'tower') { this.s.tower = Math.max(0, this.s.tower - 10); a.floorKills = 0; }
    else if (f.kind === 'mob') { a.losses = (a.losses || 0) + 1; if (a.losses >= 3 && this.s.zone > 0) { a.losses = 0; this.s.zone--; this.emit('retreat', { z: this.s.zone }); } }
    else if (f.kind !== 'raid' && f.kind !== 'stray') { const ko = a.ko; this.leave(); a.ko = ko; }
    a.wait = 0.5;
  },

  // ------------------------------------------------------------ rewards
  kill(f) {
    const a = this.a, s = this.s; a.foe = null; a.lastHit = null; a.queue.length = 0;
    this.hype(T.hypePerKill);
    const loot = a.frenzy > 0 ? T.frenzyLootMult : 1;
    this.emit('kill', { kind: f.kind, elite: f.elite, name: f.name });
    switch (f.kind) {
      case 'stray': s.kibble += 2; a.wait = 1.5; break;
      case 'mob': this.mobReward(f.z, f.elite, loot); a.losses = 0; a.wait = this.st.spawn; break;
      case 'tower': this.towerReward(loot); a.wait = this.st.spawn * 0.6; break;
      case 'boss': {
        this.beatBoss(false);
        this.calc();
        if (s.boss < E.maxBoss && (a.chain ? this.bossOdds() > (a.auto ? 1.3 : 0.8) : false)) { a.wait = T.bossGapSec; a.hp = Math.min(1, a.hp + 0.5); }
        else { this.leave(); a.wait = 1.4; }
        break;
      }
      case 'fiend': this.fiendReward(f.i); this.leave(); a.wait = 2; break;
    }
  },
  dropLevel(z) { return this.perkN('p_l') * 2 + Math.floor(clamp(Math.log2(Math.max(1, this.st.power / zoneStat(z) / 2)), 0, 6)) * 2 + (this.r() < 0.1 ? 5 : 0); },
  mobReward(z, elite, loot = 1) {
    const s = this.s, a = this.a; s.n.kills++;
    const k = zoneKibble(z) * (elite ? 4 : 1) * (0.8 + this.r() * 0.4);
    const got = cap(k * this.st.kibble * loot);
    s.bestDrop = Math.max(s.bestDrop, zoneKibble(z) * (elite ? 4 : 1));
    s.kibble = cap(s.kibble + got);
    if (!this.quiet) this.emit('kibble', { v: got });
    if (s.quest.need && s.quest.z === z && this.r() < 0.5) s.quest.got = Math.min(s.quest.need, s.quest.got + 1);
    const ch = (elite ? T.dropChance : T.mobDropChance) * this.st.drop * loot;
    if (elite) {
      s.n.elites++;
      let n = Math.floor(ch) + (this.r() < ch % 1 ? 1 : 0);
      if (!n && SW.pity && a.pity >= T.pityKills) n = 1;
      if (s.n.elites <= 2) n = Math.max(n, 1);
      a.pity = n ? 0 : a.pity + 1;
      for (let i = 0; i < Math.min(n, 3); i++) this.addItem(this.pickDrop(z), this.dropLevel(z) + 1 + Math.floor(Math.max(0, n - 3)));
      if (this.r() < 0.3) this.gainTreats(0.5 * 1.6 ** z);
    } else {
      if (this.r() < ch || s.n.kills === 1) this.addItem(this.pickDrop(z), this.dropLevel(z));
      if (this.r() < 0.25) { s.chew += 1 + Math.floor(z / 2); }
    }
    if (z >= 1 && this.r() < 0.012 * Math.min(4, this.st.drop)) this.addItem(TAG, Math.max(1, Math.floor((4 + z) / (1 + s.tag))));
    if (this.r() < T.surpriseChance * 0.25) { s.kibble = cap(s.kibble + got * 8); s.chew += 3; this.emit('surprise', { v: got * 8 }); }
  },
  pickDrop(z) {
    // Favour pieces you lack or have least of, so sets fill in.
    let best = 0, bw = Infinity;
    for (let i = 0; i < 6; i++) { const w = this.s.item[z * 6 + i] + this.r() * 60 - (this.s.item[z * 6 + i] < 0 ? 100 : 0); if (w < bw) { bw = w; best = i; } }
    return z * 6 + best;
  },
  towerReward(loot = 1) {
    const s = this.s, a = this.a; s.n.kills++;
    s.claws = cap(s.claws + (0.08 + s.tower * 0.006) * (1 + this.m.claw) * loot);
    if (this.r() < 0.1) s.chew += 2;
    if (++a.floorKills >= 5) {
      a.floorKills = 0; s.tower = Math.min(5000, s.tower + 1);
      if (s.tower > s.towerBest) { s.towerBest = s.tower; this.gainTreats(2 + s.tower * 0.5); if (s.tower % 10 === 0) { s.claws += 5 + s.tower / 5; this.emit('floor', { f: s.tower }); } }
    }
  },
  fiendCd(i) { return C.FIENDS[i].cd * Math.max(0.3, 1 - 0.1 * this.perkN('p_f') - 0.04 * this.s.chals[5]); },
  fiendReward(i) {
    const s = this.s, first = !s.fiendKills[i]; s.fiendKills[i]++; s.n.fiends++; s.fiendCd[i] = this.fiendCd(i);
    const t = this.gainTreats(this.bossTreats(C.FIENDS[i].boss) * (first ? 15 : 5));
    this.emit('fiendDown', { i, name: C.FIENDS[i].name, first, treats: t, unlock: C.FIENDS[i].unlock });
    this.addItem(C.SETS.length * 6 + i, first ? 10 : 10 + Math.floor(this.r() * 10));
    s.chew += 20 + i * 10;
    if (this.has('grove') || i === 1) s.seeds += 5 + i * 3;
    if (i >= 2) s.claws += 10 * i;
    this.unlockCheck(false); this.calc();
  },
  raidReward(share, won) {
    const s = this.s; if (won) s.n.raids++;
    const k = won ? 1 : 0.3, z = zoneForBoss(s.best);
    const t = this.gainTreats(Math.max(5, this.bossTreats(Math.max(6, s.best)) * 4) * k * (0.6 + share));
    s.chew += Math.round(15 * k + z * 2); s.kibble = cap(s.kibble + zoneKibble(z) * 60 * k * this.st.kibble);
    if (won && this.has('hunt')) this.addItem(this.pickDrop(Math.min(z, s.zone + 1)), 8);
    this.emit('raidReward', { won, treats: t });
  },
  pet() { this.s.n.pets++; this.hype(0.5); this.emit('pet'); },

  // ------------------------------------------------------------ offline
  catchUp(sec) {
    sec = Math.min(sec, T.offlineCapSec); if (sec <= 0) return null;
    const s = this.s, before = { kibble: s.kibble, treats: s.treats, kills: s.n.kills, boss: s.boss, drops: s.n.drops, lv: B.train.reduce((t, i) => t + s.lv[i], 0) };
    const wasQ = this.quiet; this.quiet = true; this.offline = true;
    const steps = Math.min(T.offlineSteps, Math.ceil(sec)), dt = sec / steps;
    let budget = 4000, carry = 0;
    const mode = this.a.mode === 'tower' ? 'tower' : this.a.mode === 'rest' ? 'rest' : 'hunt';
    for (let i = 0; i < steps; i++) {
      this.calc(); this.step(dt);
      if (s.auto.pounce && this.shopN('pounce')) { let g = 0; while (s.boss < E.maxBoss && this.bossOdds() > 1.6 && g++ < 20) this.beatBoss(true); }
      if (mode === 'hunt' && this.has('hunt')) {
        let z = s.zone; while (z > 0 && this.zoneOdds(z) < 1) z--;
        if (this.zoneOdds(z) >= 1) {
          const f = this.mobStats(z, 'bruiser', false), per = f.hp / this.dmg(this.st.power, f.def) * 0.8 + this.st.spawn;
          carry += dt / Math.max(1, per);
          const n = Math.floor(carry); carry -= n;
          const real = Math.min(n, Math.ceil(budget / (steps - i)));
          for (let j = 0; j < real; j++) this.mobReward(z, this.r() < T.eliteChance);
          budget -= real;
          if (n > real) { s.n.kills += n - real; s.kibble = cap(s.kibble + (n - real) * zoneKibble(z) * 1.5 * this.st.kibble); }
        }
      } else if (mode === 'tower') {
        const f = Math.min(s.tower, this.bestFloor()); s.tower = Math.max(0, f);
        const n = dt / 4; s.n.kills += Math.floor(n); s.claws += n * (0.08 + s.tower * 0.006) * (1 + this.m.claw);
      }
      if (s.auto.fiend) for (let j = 0; j < C.FIENDS.length; j++) if (s.fiendKills[j] && !s.fiendCd[j] && this.fiendOdds(j) > 1.3) this.fiendReward(j);
    }
    this.offline = false; this.quiet = wasQ; this.calc(); this.checkAch();
    return { sec, kibble: Math.max(0, s.kibble - before.kibble), treats: Math.max(0, s.treats - before.treats), kills: s.n.kills - before.kills, bosses: s.boss - before.boss, drops: s.n.drops - before.drops, levels: B.train.reduce((t, i) => t + s.lv[i], 0) - before.lv };
  },
});
export { Game };
