// Goals and scoring for one evening at the table. Pure logic, no DOM.
import { T } from './tuning.js';

// kind -> how an actor event advances it
const KINDS = {
  pick: { obj: 'pad', title: () => 'Pick up the controller', on: e => e.type === 'held' && e.obj === 'pad' },
  ring: { obj: 'pad', title: n => (n === 1 ? 'Fly through a ring' : `Fly through ${n} rings`), on: e => e.type === 'ring' },
  spark: { obj: 'pad', title: n => `Beam in ${n} sparks`, on: e => e.type === 'spark' },
  flip: { obj: 'pad', title: n => (n === 1 ? 'Do a drone flip' : `Do ${n} drone tricks`), on: e => e.type === 'flip' || e.type === 'pulse' },
  sip: { obj: 'mug', title: n => (n === 1 ? 'Take a sip of coffee' : `Take ${n} sips of coffee`), on: e => e.type === 'sip' },
  catch: { obj: 'ball', title: n => `Catch the ball ${n} times in a row`, on: e => e.type === 'catch', reset: e => e.type === 'miss' || (e.type === 'place' && e.obj === 'ball') },
  perfect: { obj: 'ball', title: n => (n === 1 ? 'Land a perfect catch' : `Land ${n} perfect catches`), on: e => e.type === 'catch' && e.grade === 'perfect' },
  drawer: { obj: 'drawer', title: () => 'Find the star in the drawer', on: e => e.type === 'drawerDone' && e.open },
  lamp: { obj: 'lamp', title: () => 'Switch on the lamp', on: e => e.type === 'switch' && e.on },
  wave: { obj: 'wave', title: () => 'Wave to the table', on: e => e.type === 'wave' },
  cheer: { obj: 'cheer', title: () => 'Give a thumbs up', on: e => e.type === 'cheer' },
};

const FIRST = [['pick', 1], ['ring', 4], ['spark', 5], ['flip', 2], ['sip', 1], ['catch', 3], ['drawer', 1], ['lamp', 1]];
// Seconds a relaxed player needs per unit of each goal.
const PAR = { pick: 4, ring: 5, spark: 3.5, flip: 4, sip: 6, catch: 2.5, perfect: 8, drawer: 5, lamp: 4, wave: 4, cheer: 4 };

function shuffle(a, rand) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** The plan for evening `round` (0 = the guided first evening). */
export function planFor(round = 0, rand = Math.random, { assist = false } = {}) {
  let list = FIRST;
  if (round > 0) {
    const hard = Math.min(round, 3);
    const air = shuffle([['ring', 4 + hard], ['spark', 5 + hard], ['flip', 1 + Math.min(hard, 2)]], rand);
    const rest = shuffle([
      [['sip', 1 + (hard > 1 ? 1 : 0)]],
      [[assist || rand() < 0.6 ? 'catch' : 'perfect', 0]],
      [['drawer', 1]], [['lamp', 1]],
      [[rand() < 0.5 ? 'wave' : 'cheer', 1]],
    ], rand);
    for (const g of rest) if (g[0][0] === 'catch') g[0][1] = 3 + hard; else if (g[0][0] === 'perfect') g[0][1] = Math.min(hard, 2);
    list = shuffle([air, ...rest], rand).flat();
  }
  return list.slice(0, T.sessionGoals).map(([kind, need]) => ({ kind, need, have: 0, obj: KINDS[kind].obj, title: KINDS[kind].title(need) }));
}

export const parFor = g => (PAR[g.kind] * g.need + 2) * (T.goalParSec / 10);
export function speedBonus(sec, par = T.goalParSec) {
  const k = Math.max(0, Math.min(1, 1 - (sec - par * 0.6) / (par * 1.4)));
  return Math.round((k * T.speedBonusMax) / 5) * 5;
}

export class Session {
  constructor({ round = 0, rand = Math.random, free = false, assist = false } = {}) {
    this.free = free; this.round = round;
    this.goals = free ? [] : planFor(round, rand, { assist });
    this.index = 0; this.score = 0; this.time = 0; this.goalT = 0;
    this.flipT = -99; this.over = false;
    this.tally = { rings: 0, sparks: 0, catches: 0, perfects: 0, sips: 0, tricks: 0, bestStreak: 0, together: 0, stars: 0, bonus: 0 };
  }
  get goal() { return this.goals[this.index] || null; }
  get done() { return this.index; }

  update(dt) { if (!this.over) { this.time += dt; this.goalT += dt; } }

  add(n) { if (this.free || this.over) return 0; const before = this.score; this.score = Math.min(T.maxScore, this.score + n); return this.score - before; }

  /** Feed one event. Returns { points, label, completed: [goal], feat }. */
  record(e) {
    const out = { points: 0, label: '', completed: [], feat: 0 };
    const t = this.tally;
    let pts = 0;
    switch (e.type) {
      case 'ring': t.rings++; pts = T.ringPoints; out.label = 'Ring'; out.feat = 2; break;
      case 'spark': t.sparks++; pts = T.sparkPoints; out.label = 'Spark'; out.feat = 1; break;
      case 'flip': case 'pulse':
        t.tricks++;
        if (this.time - this.flipT >= T.flipCoolSec) { this.flipT = this.time; pts = T.flipPoints; out.label = e.type === 'pulse' ? 'Pulse' : 'Trick'; out.feat = 1; }
        break;
      case 'sip': t.sips++; pts = T.sipPoints; out.label = 'Sip'; out.feat = 1; break;
      case 'catch': {
        t.catches++; t.bestStreak = Math.max(t.bestStreak, e.streak);
        const perfect = e.grade === 'perfect'; if (perfect) t.perfects++;
        pts = T.catchPoints + (perfect ? T.perfectPoints : 0) + Math.min(e.streak - 1, T.streakCap) * T.streakStep;
        out.label = perfect ? 'Perfect' : 'Catch'; out.feat = perfect ? 2 : 1;
        break;
      }
      case 'together': t.together++; pts = T.togetherPoints; out.label = e.label || 'Together'; out.feat = 2; break;
      case 'star': t.stars++; pts = T.starPoints; out.label = 'Golden star'; out.feat = 4; break;
      case 'glow': pts = T.glowPoints; out.label = 'Table glow'; break;
      case 'drawerDone': case 'switch': out.feat = 1; break;
    }
    out.points = this.add(pts);
    const g = this.goal;
    if (g && !this.over) {
      const k = KINDS[g.kind];
      if (k.reset?.(e)) g.have = 0;
      else if (k.on(e)) {
        g.have++;
        if (g.have >= g.need) out.points += this.complete(out);
      }
    }
    return out;
  }

  complete(out) {
    const g = this.goal, bonus = speedBonus(this.goalT, parFor(g));
    g.have = g.need; g.bonus = bonus; g.sec = this.goalT;
    this.tally.bonus += bonus;
    const pts = this.add(T.goalPoints + bonus);
    out.completed.push(g); out.feat += 2;
    this.index++; this.goalT = 0;
    if (this.index >= this.goals.length) this.over = true;
    return pts;
  }

  /** Resolve goals whose end state already holds. */
  settle(actor) {
    const out = { points: 0, label: '', completed: [], feat: 0 };
    while (this.goal && !this.over) {
      const k = this.goal.kind;
      const met = (k === 'lamp' && actor.lampOn) || (k === 'drawer' && actor.drawerOpen) ||
        (k === 'pick' && actor.holding === 'pad' && actor.ready);
      if (!met) break;
      out.points += this.complete(out);
    }
    return out;
  }
}

export const RANKS = [[0, 'Settling in'], [1600, 'Handy'], [2000, 'Steady hands'], [2400, 'Sure hands'], [2900, 'Golden hands']];
export function rankFor(score) { let r = RANKS[0][1]; for (const [min, name] of RANKS) if (score >= min) r = name; return r; }
