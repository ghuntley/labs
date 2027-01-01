// Computer players. Each bot drives one hero through the same orders a person gives.
import { R, DT } from './rules.js';
import { HEROES, ITEMS } from './data.js';
import { MAP, W, lanePoint, laneLength, laneProject, nearestLane, blockedCell, nearestOpen } from './map.js';
import { K } from './sim.js';

export const LEVELS = [
  { name: 'Novice', think: 0.6, aim: 1.3, cast: 0.35, dodge: 0.1, lastHit: 0.3, aggro: 0.8, retreat: 0.2, income: 0.8, gambit: 0.3, push: 0.6 },
  { name: 'Club', think: 0.4, aim: 0.7, cast: 0.6, dodge: 0.4, lastHit: 0.6, aggro: 1, retreat: 0.26, income: 1, gambit: 0.6, push: 0.8 },
  { name: 'Master', think: 0.28, aim: 0.35, cast: 0.85, dodge: 0.7, lastHit: 0.85, aggro: 1.08, retreat: 0.28, income: 1.1, gambit: 0.85, push: 0.95 },
  { name: 'Grandmaster', think: 0.2, aim: 0.12, cast: 1, dodge: 0.9, lastHit: 1, aggro: 1.15, retreat: 0.28, income: 1.3, gambit: 1, push: 1.1 },
];
// A continuous skill from 0 (Novice) to 1 (Grandmaster), blended between the named levels.
export function skill(x) {
  const f = Math.max(0, Math.min(1, x)) * (LEVELS.length - 1), i = Math.min(LEVELS.length - 2, Math.floor(f)), k = f - i;
  const A = LEVELS[i], B = LEVELS[i + 1], o = { name: (k < 0.5 ? A : B).name, skill: x };
  for (const key in A) if (key !== 'name') o[key] = A[key] + (B[key] - A[key]) * k;
  return o;
}
const levelOf = l => (l && typeof l === 'object' ? l : LEVELS[l] || LEVELS[1]);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const frac = u => u.hp / u.max;

// Shared plan for one side.
class Team {
  constructor(sim, team, bots) { this.sim = sim; this.team = team; this.bots = bots; this.mode = 'lane'; this.lane = 1; this.t = 0; this.until = 0; this.rally = null; this.urgent = false; }
  update() {
    const s = this.sim, me = this.team, foe = 1 - me;
    if ((this.t -= DT) > 0) return;
    this.t = 1;
    const mine = s.heroes.filter(h => h.team === me), theirs = s.heroes.filter(h => h.team === foe);
    const up = mine.filter(h => !h.dead), down = theirs.filter(h => h.dead && h.respawn > 2.5).length;
    const king = s.kings[me], eking = s.kings[foe];
    const L = levelOf(this.bots.levels[me]);
    // Behind on the clock with little left: all in.
    const left = s.clock[me], lead = left - s.clock[foe];
    this.urgent = (left < 50 && lead < 3) || (left < 80 && lead < -15);
    if (this.rally && s.t > this.rally.until) this.rally = null;
    // Defend the court or a threatened inner tower.
    const raiders = theirs.filter(h => !h.dead && dist(h, king) < 11);
    const creepsHome = s.units.filter(u => u.k === K.creep && !u.dead && u.team === foe && dist(u, king) < 8).length;
    // Race instead of defending when their King is weaker or our flag is about to fall.
    const race = eking.exposed && (frac(eking) < frac(king) - 0.15 || (this.urgent && left < 25));
    if (king.exposed && !race && (raiders.length || creepsHome >= 3)) { this.set('defend', king, 3); return; }
    if (!this.urgent) for (const t of s.towers) {
      if (t.team !== me || t.dead || s.t - (t.lastHurt ?? -99) > 3) continue;
      const n = theirs.filter(h => !h.dead && dist(h, t) < 8).length;
      if (n >= 2 || (n >= 1 && t.tier === 1 && frac(t) < 0.7)) { this.set('defend', t, 4, t.lane); return; }
    }
    if (s.t < this.until && this.mode !== 'defend') {
      if (this.mode === 'boss' && (!s.boss.unit || this.urgent)) this.until = 0;
      else if (!(this.urgent && this.mode === 'lane')) return;
    }
    const lvl = mine.reduce((a, h) => a + h.lvl, 0) / mine.length;
    const power = hs => hs.reduce((a, h) => a + (h.dead ? 0 : (h.lvl + 4) * (0.4 + frac(h))), 0);
    const edge = power(mine) / Math.max(1, power(theirs));
    const healthy = up.filter(h => frac(h) > 0.5).length;
    if (this.urgent || s.trouble) { if (up.length) { this.set('push', null, 20, this.pickLane()); return; } }
    if (s.boss.unit && lvl >= 6 && healthy >= 3 && (down >= 1 || edge > 1.1) && !eking.exposed && s.rand() < 0.5) { this.set('boss', MAP.pit, 25); return; }
    const span = Math.max(90, Math.min(s.base[0], s.base[1]));
    const late = s.t > span * 0.5;
    if (s.t > span * 0.22 && healthy >= 2 && (down >= 1 || edge > 1.2 || (late && healthy >= 3 && s.rand() < 0.35 * L.push) || (eking.exposed && s.rand() < 0.5 * L.push) || (lead < -10 && s.rand() < 0.2 * L.push))) {
      this.set('push', null, 25, this.pickLane()); return;
    }
    if (s.boss.unit && lvl >= 7 && healthy >= 3 && s.rand() < 0.12) { this.set('boss', MAP.pit, 25); return; }
    this.set('lane', null, 4);
  }
  set(mode, at, dur, lane) {
    if (mode === 'defend' && this.mode === 'defend') { this.at = at; this.until = this.sim.t + dur; return; }
    this.mode = mode; this.at = at; this.until = this.sim.t + dur; if (lane !== undefined) this.lane = lane;
  }
  pickLane() {
    const s = this.sim; let best = 1, bs = -1e9;
    for (let l = 0; l < 3; l++) {
      const ts = s.towers.filter(t => t.team !== this.team && t.lane === l);
      let sc = ts.reduce((a, t) => a + (t.dead ? 3 : 1 - frac(t)), 0) + s.rand() * 1.5;
      const human = s.heroes.find(h => h.team === this.team && !h.bot && !h.dead);
      if (human && nearestLane(human.x, human.z) === l) sc += 1.5;
      if (sc > bs) { bs = sc; best = l; }
    }
    return best;
  }
}

export class Bots {
  constructor(sim, levels = [1, 1]) {
    this.sim = sim; this.levels = levels;
    this.teams = [new Team(sim, 0, this), new Team(sim, 1, this)];
    this.brains = sim.heroes.map(h => ({ h, t: sim.rand() * 0.5, state: 'lane', goal: null, seen: new Map(), strafe: sim.rand() < 0.5 ? 1 : -1, spot: null, spotT: 0, idleUntil: 0 }));
  }
  // A human ping rallies allied bots.
  ping(slot, kind, x, z) {
    const h = this.sim.heroes[slot], T = this.teams[h.team];
    if (kind === 2) { T.rally = null; if (T.mode === 'push') T.set('lane', null, 10); return; }
    T.rally = { x, z, kind, until: this.sim.t + 14, by: h };
  }
  update() {
    for (const T of this.teams) T.update();
    for (const b of this.brains) {
      const h = b.h;
      if (!h.bot && !h.pilot) continue;
      if ((b.t -= DT) > 0) continue;
      const L = levelOf(b.level ?? this.levels[h.team]);
      b.t = L.think * (0.8 + this.sim.rand() * 0.4);
      b.L = L;
      this.think(b, h, L);
    }
  }

  go(b, x, z, amove = false) {
    const h = b.h;
    if (Math.hypot(h.x - x, h.z - z) < 0.4) return;
    const o = h.order;
    if (o && (o.t === 'move' || o.t === 'amove') && (o.t === 'amove') === amove && Math.hypot(o.x - x, o.z - z) < 0.8) return;
    this.sim.cmd(h.slot, { t: 'move', x, z, a: amove });
  }
  hit(b, t) { const h = b.h; if (h.order?.t === 'attack' && h.order.id === t.id) return; this.sim.cmd(h.slot, { t: 'attack', id: t.id }); }
  ready(h, i) { return !this.sim.castBlock(h, i); }
  cast(b, i, x, z) {
    const e = b.L.aim, r = this.sim.rand;
    return !this.sim.cmd(b.h.slot, { t: 'cast', i, x: x + (r() - 0.5) * e, z: z + (r() - 0.5) * e });
  }

  // Front line of a lane for this team, as distance from own end.
  front(team, lane) {
    const s = this.sim, L = laneLength(lane);
    let best = -1;
    for (const u of s.units) {
      if (u.k !== K.creep || u.dead || u.owner || u.team !== team || u.lane !== lane || u.s === undefined) continue;
      const p = team ? L - u.s : u.s; if (p > best) best = p;
    }
    return best;
  }
  along(team, lane, p) { const L = laneLength(lane); return lanePoint(lane, team ? L - p : p); }
  prog(team, lane, u) { const p = laneProject(lane, u.x, u.z).s; return team ? laneLength(lane) - p : p; }
  towerDanger(h, x, z) {
    for (const t of this.sim.towers) {
      if (t.dead || t.team === h.team) continue;
      if (Math.hypot(t.x - x, t.z - z) < t.range + 0.8) {
        if (t.target === h || !t.target || t.target.k === K.hero) return t;
      }
    }
    return null;
  }

  think(b, h, L) {
    const s = this.sim;
    if (h.dead) { b.state = 'lane'; b.spot = null; if (s.rand() < 0.3) s.autoShop(h); return; }
    if (s.rand() < 0.35 || s.t < 3) { if (!h.pilot || h.autoBuy || b.shop) s.autoShop(h); }
    if (s.talentPending(h) >= 0) s.autoLearn(h, true);
    if (h.dash || h.chan || h.stun > 0) return;
    const d = HEROES[h.type], T = this.teams[h.team], home = MAP.fountains[h.team];
    const foes = [], allies = [];
    for (const o of s.heroes) {
      if (o === h || o.dead || o.gone > 0) continue;
      const dd = dist(o, h);
      if (o.team === h.team) { if (dd < 9) allies.push(o); }
      else if (!(o.hidden > 0) && dd < 10) foes.push(o);
    }
    foes.sort((p, q) => dist(p, h) - dist(q, h));

    // items
    h.items.forEach((i, k) => {
      const it = ITEMS[i]; if (!it.active || h.itemCd[i] > 0) return;
      if (it.id === 'chalice' && (frac(h) < 0.55 || h.mana < h.maxMana * 0.25)) s.useItem(h, k);
      else if (it.id === 'aegisplate' && foes.length && frac(h) < 0.6) s.useItem(h, k);
      else if (it.id === 'salve' && frac(h) < 0.5) s.useItem(h, k);
    });

    // dodge telegraphs
    for (const z of s.zones) {
      if (z.team === h.team || z.follow === h) continue;
      if (z.fired && !z.dur) continue;
      if (!s.inZone(z, h)) continue;
      let v = b.seen.get(z.id);
      if (v === undefined) { v = s.rand() < L.dodge; b.seen.set(z.id, v); if (b.seen.size > 30) b.seen.clear(); }
      if (!v) continue;
      let dx = h.x - z.x, dz = h.z - z.z; const l = Math.hypot(dx, dz) || 1;
      if (z.shape === 0) { dx /= l; dz /= l; if (l < 0.05) dx = 1; this.flee(b, h.x + dx * (z.r - l + 1.2), h.z + dz * (z.r - l + 1.2)); }
      else {
        for (let a = 0; a < 16; a++) {
          const ang = a / 16 * Math.PI * 2, p = { x: h.x + Math.cos(ang) * 2.2, z: h.z + Math.sin(ang) * 2.2, r: 0.4 };
          if (!s.inZone(z, p) && !blockedCell(p.x | 0, p.z | 0)) { this.flee(b, p.x, p.z); break; }
        }
      }
      return;
    }

    if (h.recall > 0) return;
    const hp = frac(h);
    const strength = u => (0.25 + frac(u)) * (6 + u.lvl) * (1 + u.earned / 6000);
    let my = strength(h), their = 0;
    for (const a of allies) my += strength(a) * 0.85;
    for (const f of foes) their += strength(f) * (dist(f, h) < 7 ? 1 : 0.6);
    for (const t of s.towers) if (!t.dead && dist(t, h) < 7) { if (t.team === h.team) my += 5; else their += 6; }

    // retreat
    if (b.state === 'heal') {
      if ((hp > 0.85 && h.mana > h.maxMana * 0.4) || (T.urgent && hp > 0.4 && s.clock[h.team] < 25)) b.state = 'lane';
      else if (dist(h, home) < R.fountainRadius - 0.5) { s.autoShop(h); return; }
    }
    const outmatched = foes.length && their > my * 1.6 && hp < 0.6;
    const desperate = T.urgent && s.clock[h.team] < 25;
    if (b.state !== 'heal' && !desperate && (hp < L.retreat || outmatched)) {
      const prey = foes[0];
      if (!(prey && frac(prey) < hp * 0.7 && dist(prey, h) < 4 && foes.length === 1)) b.state = 'heal';
    }
    if (b.state === 'heal') {
      const f = foes[0];
      if (f && dist(f, h) < 6) {
        this.escapeTools(b, h, f);
        const l = dist(home, h) || 1;
        if (h.charges > 0 && s.rand() < L.gambit && dist(f, h) < 4) { s.cmd(h.slot, { t: 'gambit', x: h.x + (home.x - h.x) / l * 5, z: h.z + (home.z - h.z) / l * 5 }); return; }
      } else if (h.recallCd <= 0 && dist(h, home) > 14 && s.t - h.lastHurt > 2.5) { s.cmd(h.slot, { t: 'recall' }); return; }
      if (d.key === 'bishop' && this.ready(h, 2)) this.cast(b, 2, h.x, h.z);
      this.go(b, home.x + ((h.slot % 3) - 1), home.z);
      return;
    }

    // fight heroes
    if (foes.length) {
      let tgt = null, bs = 1e9;
      for (const f of foes) {
        const sc = dist(f, h) + frac(f) * 6 + (this.towerDanger(h, f.x, f.z) ? 5 : 0) + (f === b.focus ? -1.5 : 0);
        if (sc < bs) { bs = sc; tgt = f; }
      }
      b.focus = tgt;
      const dd = dist(tgt, h), ratio = my / Math.max(0.1, their);
      const danger = this.towerDanger(h, tgt.x, tgt.z);
      const killable = frac(tgt) < 0.3 && hp > 0.35;
      const defending = T.mode === 'defend' && T.at && dist(T.at, h) < 12;
      const want = (ratio * (L.aggro + s.mods[h.team].aggro) > 1.05 && dd < 7) || killable || (defending && dd < 8) || (dd < h.range + 0.8 && ratio > 0.75) || (s.t - h.lastHurt < 1.5 && tgt === [...h.hurtBy.keys()].map(k => s.heroes[k]).find(o => o === tgt) && ratio > 0.8);
      const early = s.t < 12 && !killable;
      if (want && !(danger && !killable && !(ratio > 1.8 && hp > 0.6)) && !(early && dd > h.range + 1)) {
        if (s.rand() < L.cast + 0.15) this.fight(b, h, tgt, foes, allies, ratio);
        if (h.dash || h.chan) return;
        // kite: ranged heroes step back from melee between shots
        if (!d.melee && HEROES[tgt.type].melee && dd < 2.2 && h.cd > 0.3 && s.rand() < L.dodge) {
          const l = dd || 1; this.go(b, h.x + (h.x - tgt.x) / l * 2, h.z + (h.z - tgt.z) / l * 2); return;
        }
        this.hit(b, tgt); return;
      }
      // poke from safety
      if (!early && dd < 7 && s.rand() < L.cast * 0.5) this.poke(b, h, tgt);
      if (ratio < 0.7 && dd < 6) {
        const l = dist(home, h) || 1;
        this.go(b, h.x + (home.x - h.x) / l * 4, h.z + (home.z - h.z) / l * 4); return;
      }
    }
    // support out of combat
    if (d.key === 'bishop' && this.ready(h, 2) && (hp < 0.6 || allies.some(a => frac(a) < 0.55 && dist(a, h) < 6))) this.cast(b, 2, h.x, h.z);

    // back off from tower fire
    const tw = s.towers.find(t => !t.dead && t.team !== h.team && t.target === h);
    if (tw && !(frac(tw) < 0.15 && hp > 0.5) && !(desperate && hp > 0.3) && !(T.mode === 'push' && hp > 0.7 && allies.length >= 2)) {
      const l = dist(tw, h) || 1;
      const p = this.along(h.team, tw.lane, this.prog(h.team, tw.lane, tw) - tw.range - 1.5);
      this.go(b, p.x + (h.x - tw.x) / l * 0.5, p.z); return;
    }

    // objectives
    const eking = s.kings[1 - h.team];
    if (T.rally && T.rally.by !== h) {
      const r = T.rally;
      if (eking.exposed && dist(r, eking) < 8) return this.siege(b, h, eking);
      if (s.boss.unit && dist(r, s.boss.unit) < 6) { if (dist(h, s.boss.unit) < 8) this.hit(b, s.boss.unit); else this.go(b, r.x, r.z); return; }
      if (dist(h, r) > 3) { this.go(b, r.x + (h.slot % 3 - 1), r.z, true); return; }
    }
    if (eking.exposed && (T.mode === 'push' || dist(h, eking) < 12)) {
      if (T.mode === 'push' || dist(h, eking) < 9) {
        if (dist(h, eking) < 10) return this.siege(b, h, eking);
        const lane = this.openLane(h);
        return this.push(b, h, lane);
      }
    }
    if (T.mode === 'defend' && T.at) {
      const close = dist(h, T.at);
      const responders = s.heroes.filter(o => o.team === h.team && !o.dead && o.bot).sort((p, q) => dist(p, T.at) - dist(q, T.at));
      if (T.at.k === K.king || close < 22 || responders.indexOf(h) < 2) {
        if (T.at.k === K.king && close > 25 && h.recallCd <= 0 && !foes.length) { s.cmd(h.slot, { t: 'recall' }); return; }
        if (close > 4) { this.go(b, T.at.x + ((h.slot % 3) - 1) * 1.5, T.at.z + (h.team ? 2 : -2), close < 12); return; }
        const c = s.nearest(h, h.x, h.z, 7, o => o.k !== K.neutral, false);
        if (c) this.hit(b, c);
        return;
      }
    }
    if (T.mode === 'boss' && s.boss.unit) {
      const boss = s.boss.unit;
      if (dist(h, boss) < 7) { if (s.rand() < L.cast * 0.4) this.farmSpells(b, h, boss, true); this.hit(b, boss); }
      else this.go(b, boss.x, boss.z);
      return;
    }
    // runes
    for (const r of s.runes) if (r.kind >= 0 && !foes.length && !T.urgent && dist(h, r) < (s.clock[h.team] < s.clock[1 - h.team] - 8 ? 14 : 9) * (0.6 + L.push * 0.5)) { this.go(b, r.x, r.z); return; }
    if (T.mode === 'push') return this.push(b, h, T.lane);

    // jungle when the lane is quiet
    if (b.camp) {
      const m = s.units.find(u => u.camp === b.camp && !u.dead);
      if (!m || hp < 0.4) b.camp = null;
      else { if (dist(h, m) < 5 && s.rand() < 0.3) this.farmSpells(b, h, m, true); this.hit(b, m); return; }
    }
    if (h.lvl >= 4 && hp > 0.7 && !foes.length && s.rand() < 0.03) {
      const c = s.camps.filter(c => c.alive > 0 && c.side === h.team).sort((p, q) => dist(p, h) - dist(q, h))[0];
      if (c && dist(c, h) < 16) { b.camp = c; return; }
    }
    this.laning(b, h, h.lane, foes);
  }

  flee(b, x, z) {
    const h = b.h;
    if (h.charges > 1 && this.sim.rand() < b.L.gambit * 0.5 && !this.sim.cmd(h.slot, { t: 'gambit', x: h.x + (x - h.x) * 1.5, z: h.z + (z - h.z) * 1.5 })) return;
    this.go(b, x, z);
  }
  openLane(h) {
    const s = this.sim; let best = h.lane, bd = 1e9;
    for (const t of s.towers) if (t.team !== h.team && t.tier === 1 && t.dead) { const d = laneProject(t.lane, h.x, h.z).d; if (d < bd) { bd = d; best = t.lane; } }
    return best;
  }

  laning(b, h, lane, foes) {
    const s = this.sim, d = HEROES[h.type], L = b.L;
    let f = this.front(h.team, lane);
    const own = s.towers.filter(t => t.team === h.team && t.lane === lane && !t.dead).sort((p, q) => p.tier - q.tier)[0];
    const hold = own ? this.prog(h.team, lane, own) + 1 : 4;
    if (f < 0 || f < hold - 6) f = Math.max(f, hold);
    // don't walk past the enemy front alone
    const ef = this.front(1 - h.team, lane);
    let stand = f - (d.melee ? 0.8 : 3);
    if (ef >= 0) stand = Math.min(stand, laneLength(lane) - ef - (d.melee ? 1.2 : 3.2));
    const etw = s.towers.filter(t => t.team !== h.team && t.lane === lane && !t.dead).sort((p, q) => p.tier - q.tier)[0];
    if (etw) {
      const tp = this.prog(h.team, lane, etw);
      const tanking = etw.target && etw.target.k === K.creep;
      if (!tanking) stand = Math.min(stand, tp - etw.range - 1.2);
      else if (f > tp - 6) {
        // siege with the wave
        const c = s.nearest(h, h.x, h.z, 5, o => o.k === K.creep, false);
        if (c && dist(c, h) < 4 && s.rand() < 0.35) { this.hit(b, c); return; }
        this.hit(b, etw); return;
      }
    }
    // farm
    let pick = null, bs = 1e9, count = 0, any = null;
    for (const o of s.units) {
      if (o.dead || o.k !== K.creep || o.team === h.team) continue;
      const dd = dist(o, h); if (dd > 6.5) continue;
      count++; any = any || o;
      if (this.towerDanger(h, o.x, o.z)) continue;
      const lethal = o.hp <= h.atk * 1.25;
      const sc = (lethal ? 0 : 10) + o.hp / 100 + dd * 0.3;
      if (sc < bs) { bs = sc; pick = o; }
    }
    if (pick) {
      if (count >= 3 && h.mana > h.maxMana * 0.5 && s.rand() < L.cast * 0.35) this.farmSpells(b, h, pick, false);
      if (bs < 10 ? s.rand() < L.lastHit + 0.1 : (!foes.length || s.rand() < 0.5 || !d.melee && foes.length === 0) && (h.order?.t !== 'move' || s.rand() < 0.5)) {
        if (bs < 10 || count > 2 || !foes.length || L.lastHit < 0.5) { this.hit(b, pick); return; }
      }
      if (h.order?.t === 'attack' && h.target && !h.target.dead && h.target.k === K.creep) return;
    }
    if (s.t > (b.strafeT || 0)) { b.strafeT = s.t + 2 + s.rand() * 3; b.strafe = (s.rand() - 0.5) * 2.4; }
    const p = this.along(h.team, lane, Math.max(1, stand));
    const q = nearestOpen(p.x + b.strafe, p.z);
    if (dist(h, q) > 1.2) this.go(b, q.x, q.z);
  }

  push(b, h, lane) {
    const s = this.sim;
    const etw = s.towers.filter(t => t.team !== h.team && t.lane === lane && !t.dead).sort((p, q) => p.tier - q.tier)[0];
    if (!etw) { const k = s.kings[1 - h.team]; if (dist(h, k) < 10) return this.siege(b, h, k); }
    const goal = etw || s.kings[1 - h.team];
    const f = this.front(h.team, lane), gp = etw ? this.prog(h.team, lane, etw) : laneLength(lane);
    const group = s.heroes.filter(o => o.team === h.team && !o.dead && dist(o, goal) < 10).length;
    const foesUp = s.heroes.filter(o => o.team !== h.team && !o.dead).length;
    const covered = s.creepsNear(h.team, goal);
    const T = this.teams[h.team];
    if (covered || T.urgent || (group >= 2 && (foesUp <= 1 || s.trouble || group >= 3 && frac(h) > 0.6)) || (!etw && group >= 2)) {
      if (dist(h, goal) < 9) {
        const c = s.nearest(h, h.x, h.z, 3, o => o.k === K.creep, false);
        if (c && !s.creepsNear(h.team, goal) ) { this.hit(b, c); return; }
        if (c && s.rand() < 0.15) this.farmSpells(b, h, c, false);
        this.hit(b, goal); return;
      }
      const p = this.along(h.team, lane, Math.min(gp, Math.max(f, this.prog(h.team, lane, h) + 8)));
      this.go(b, etw && dist(h, goal) < 14 ? goal.x : p.x, etw && dist(h, goal) < 14 ? goal.z : p.z, true); return;
    }
    // gather behind the wave
    const stand = Math.min(gp - 6.5, Math.max(f - 1, gp - 12));
    const p = this.along(h.team, lane, stand);
    const c = s.nearest(h, h.x, h.z, 5, o => o.k === K.creep, false);
    if (c && !this.towerDanger(h, c.x, c.z)) { if (s.rand() < 0.2) this.farmSpells(b, h, c, false); this.hit(b, c); return; }
    if (dist(h, p) > 2) this.go(b, p.x + ((h.slot % 3) - 1), p.z, true);
  }

  // Choose a square that checks the King or closes its flight.
  siege(b, h, king) {
    const s = this.sim, c = MAP.courts[king.team];
    const mates = s.heroes.filter(o => o.team === h.team && !o.dead && dist(o, king) < 10).length;
    if (!s.creepsNear(h.team, king) && mates < 2 && !s.trouble && !this.teams[h.team].urgent && frac(king) > 0.25) {
      const p = this.along(h.team, this.openLane(h), laneLength(this.openLane(h)) - 5);
      const m = s.nearest(h, h.x, h.z, 5, o => o.k === K.creep, false);
      if (m) this.hit(b, m); else this.go(b, p.x, p.z);
      return;
    }
    b.spotT -= b.L.think;
    if (!b.spot || b.spotT <= 0 || b.spotK !== king.ci * 100 + king.cj) {
      b.spotT = 2; b.spotK = king.ci * 100 + king.cj;
      s.blockers = new Set();
      const taken = new Set(this.brains.filter(o => o !== b && o.h.team === h.team && o.spot).map(o => o.spot.k));
      let best = null, bs = -1e9;
      const ghost = { x: 0, z: 0, type: h.type, team: h.team, promo: h.promo };
      const reach = h.range + king.r;
      for (let j = c.j - 6; j <= c.j + 6; j++) for (let i = c.i - 6; i <= c.i + 6; i++) {
        if (blockedCell(i, j) || taken.has(j * W + i)) continue;
        const x = i + 0.5, z = j + 0.5, dk = Math.hypot(x - king.x, z - king.z);
        if (dk < 1 || dk > Math.max(reach, R.checkReach + king.r) + 0.01) continue;
        if (Math.hypot(x - MAP.fountains[king.team].x, z - MAP.fountains[king.team].z) < R.fountainRadius + 0.5) continue;
        ghost.x = x; ghost.z = z;
        let sc = -Math.hypot(x - h.x, z - h.z) * 0.4 + (dk <= reach ? 8 : 0);
        const seen = new Set();
        for (const [a, e] of s.courtControl(ghost, [])) {
          const key = e * W + a; if (seen.has(key) || (a === i && e === j)) continue; seen.add(key);
          if (a === king.ci && e === king.cj) sc += dk <= reach ? 10 : 18;
          else if (Math.abs(a - king.ci) <= 1 && Math.abs(e - king.cj) <= 1 && s.courtAlive(king, a, e)) sc += 4;
        }
        if (sc > bs) { bs = sc; best = { x, z, k: j * W + i }; }
      }
      b.spot = best;
    }
    if (b.spot && dist(h, b.spot) > 0.45) {
      if (b.walkK !== b.spot.k || !h.order || s.t - b.walkT > 3) {
        if (b.walkK === b.spot.k && !h.order && s.t - b.walkT < 3) { /* arrived-ish */ }
        else { b.walkK = b.spot.k; b.walkT = s.t; s.cmd(h.slot, { t: 'move', x: b.spot.x, z: b.spot.z }); return; }
      } else return;
    }
    if (s.inRange(h, king, 0.1)) { h.order = { t: 'hold' }; h.target = king; h.path = null; }
    else if (!HEROES[h.type].melee || s.rand() < 0.3) this.hit(b, king);
    if (h.type === 2 && this.ready(h, 3) && s.rand() < 0.1) this.cast(b, 3, king.x, king.z);
  }

  escapeTools(b, h, f) {
    const k = HEROES[h.type].key;
    if (k === 'knight' && this.ready(h, 2)) this.cast(b, 2, h.x, h.z);
    if (k === 'bishop' && this.ready(h, 1)) this.cast(b, 1, f.x, f.z);
    if (k === 'rook') { if (this.ready(h, 1)) this.cast(b, 1, h.x, h.z); else if (this.ready(h, 0) && dist(h, f) < 2.5) this.cast(b, 0, h.x, h.z); }
    if (k === 'queen' && this.ready(h, 1)) this.cast(b, 1, f.x, f.z);
  }
  lead(t, sec) { return t.moving ? { x: t.x + Math.cos(t.face) * t.speed * sec, z: t.z + Math.sin(t.face) * t.speed * sec } : t; }
  poke(b, h, t) {
    const k = HEROES[h.type].key, dd = dist(h, t);
    if (h.mana < h.maxMana * 0.4) return;
    const p = this.lead(t, 0.3);
    if ((k === 'bishop' || k === 'queen') && this.ready(h, 0) && dd < 7) this.cast(b, 0, p.x, p.z);
    else if (k === 'queen' && this.ready(h, 1) && dd < 6) this.cast(b, 1, p.x, p.z);
    else if (k === 'knight' && this.ready(h, 1) && dd < 3.5) this.cast(b, 1, t.x, t.z);
  }
  farmSpells(b, h, t, hard) {
    const k = HEROES[h.type].key, dd = dist(h, t);
    const opts = { knight: [0], bishop: [0], rook: [0, 2], queen: [1, 0], pawn: [1, 2] }[k];
    if (hard && k === 'queen') opts.push(2);
    for (const i of opts) {
      if (!this.ready(h, i)) continue;
      const a = HEROES[h.type].abilities[i];
      if (a.aim === 'self' && a.radius && dd > a.radius) continue;
      if (a.aim !== 'self' && dd > a.range) continue;
      if (a.id === 'sacrifice' && frac(h) < 0.5) continue;
      this.cast(b, i, t.x, t.z); return;
    }
  }
  fight(b, h, t, foes, allies, ratio) {
    const s = this.sim, d = HEROES[h.type], dd = dist(h, t), k = d.key;
    const near = r => foes.filter(f => dist(f, h) < r).length;
    const around = (p, r) => foes.filter(f => dist(f, p) < r).length;
    const p = this.lead(t, 0.35);
    const big = around(t, 3.5) >= 2 || (frac(t) < 0.6 && frac(t) > 0.12) || ratio < 1;
    const C = (i, q = p) => this.ready(h, i) && this.cast(b, i, q.x, q.z);
    // close the gap with a gambit
    if (d.melee && dd > 2 && dd < 5.5 && h.charges > 0 && s.rand() < b.L.gambit * 0.6) {
      if (!s.cmd(h.slot, { t: 'gambit', x: t.x, z: t.z })) return;
    }
    if (!d.melee && dd < 1.8 && h.charges > 0 && s.rand() < b.L.gambit * 0.5) {
      const l = dd || 1; if (!s.cmd(h.slot, { t: 'gambit', x: h.x + (h.x - t.x) / l * 4, z: h.z + (h.z - t.z) / l * 4 })) return;
    }
    switch (k) {
      case 'knight':
        if (big && dd < 6 && C(3, t)) return;
        if (dd < 4 && C(0)) return;
        if (dd < 3.5 && C(1)) return;
        if (dd < 5 && C(2)) return;
        break;
      case 'bishop':
        if (big && dd < 8 && C(3, this.lead(t, 0.6))) return;
        if (dd < 6.5 && C(1, this.lead(t, 0.5))) return;
        if (dd < 7 && C(0)) return;
        if ((frac(h) < 0.7 || allies.some(a => frac(a) < 0.6)) && C(2)) return;
        break;
      case 'rook': {
        if (big && dd < 6 && C(3, this.lead(t, 0.5))) return;
        if (dd < 2.6 && C(0)) return;
        const aligned = Math.min(Math.abs(t.x - h.x), Math.abs(t.z - h.z)) < 1;
        if (aligned && dd < 5.5 && C(2)) return;
        const hurt = allies.find(a => frac(a) < 0.5 && dist(a, h) < 7);
        if (hurt && C(1, hurt)) return;
        if (frac(h) < 0.7 && dd < 3 && C(1, h)) return;
        break;
      }
      case 'queen': {
        const ax = Math.abs(t.x - h.x), az = Math.abs(t.z - h.z);
        if (big && dd < 7 && (Math.min(ax, az) < 1 || Math.abs(ax - az) < 1.3) && C(3)) return;
        if (dd < 7 && C(0)) return;
        if (dd < 6 && C(1)) return;
        if (dd < 5 && C(2)) return;
        break;
      }
      case 'pawn':
        if (big && dd < 4 && C(3)) return;
        if (dd < 6 && C(1)) return;
        if (dd < 4.3 && C(0, t)) return;
        if (near(2.4) && C(2)) return;
        break;
    }
  }
}
