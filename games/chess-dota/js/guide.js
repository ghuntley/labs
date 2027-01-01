// Opening objectives for new players, and gentle advice afterwards.
import { HEROES, ITEMS } from '../core/data.js';
import { MAP, LANE_NAMES, lanePoint, laneLength } from '../core/map.js';
import { F } from './tuning.js';
import { keyFor, keyName } from './records.js';

export class Guide {
  constructor(g, on) { this.g = g; this.on = on; this.i = 0; this.t = 0; this.tip = null; this.tipT = 0; this.said = new Set(); this.cur = null; this.wait = 0; }
  current() { return this.cur; }
  lanePos(f = 0.42) { const g = this.g, l = g.self.lane, L = laneLength(l); return lanePoint(l, g.team ? L * (1 - f) : L * f); }
  frontTower() {
    const g = this.g, p = g.pos; let best = null, bd = 1e9;
    for (const t of g.v.towers) if (t.team !== g.team && !t.dead && !t.ward) { const d = Math.hypot(t.x - p.x, t.z - p.z) - (t.lane === g.self.lane ? 8 : 0); if (d < bd) { bd = d; best = t; } }
    return best;
  }
  steps() {
    const g = this.g, T = g.app.touch, k = a => keyName(keyFor(g.app.prefs, a)), d = HEROES[g.self.type];
    return [
      { t: `Take the ${LANE_NAMES[g.self.lane]} lane`, s: T ? 'Use the stick on the left, or tap the ground, to follow your pawns.' : `${g.app.prefs.leftMove ? 'Click' : 'Right-click'} the ground or use the arrow keys to march out with your pawns.`, at: () => this.lanePos(0.36), done: () => { const p = this.lanePos(0.36); return Math.hypot(p.x - g.pos.x, p.z - g.pos.z) < 6 || g.v.t > 45; } },
      { t: 'Last-hit enemy pawns', s: `${T ? 'Tap the pawn button or an enemy pawn' : 'Click an enemy pawn'} to strike. The killing blow pays gold. A gold marker shows a pawn you can finish. (${Math.min(2, g.self.lh)}/2)`, done: () => g.self.lh >= 2, max: 50 },
      { t: `Unleash ${d.abilities[0].name}`, s: T ? 'Tap an ability to fire at the best target, or drag from it to aim.' : `Point at a foe and press ${k('a0')}, ${k('a1')} or ${k('a2')}. Hover an icon to read it.`, done: () => g.stats.casts > 0, max: 40 },
      { t: d.gambit.name, s: `${T ? 'Tap or drag the square button' : `Aim and press ${k('gambit')}`} to move like a ${d.name.toLowerCase()}. Land on a foe to capture for bonus damage.`, done: () => g.stats.gambits > 0, max: 40 },
      { t: 'Visit the armoury', s: T ? 'Tap Quick buy when it appears, or open the shop with your gold.' : `Press ${k('buy')} to quick buy, or ${k('shop')} to open the shop.`, done: () => g.self.items.length > 0, max: 60 },
      { t: 'Bring down a tower', s: 'Push with your pawn wave so the tower shoots them instead of you.', at: () => this.frontTower(), done: () => g.v.towers.some(t => t.team !== g.team && t.dead), max: 150 },
      { t: 'Checkmate the King', s: 'Fell an inner tower to expose the King. Stand on gold squares to give check, and cut off every escape.', at: () => (g.v.kings[1 - g.team].exposed ? g.v.kings[1 - g.team] : this.frontTower()), done: () => false, max: 25 },
    ];
  }
  say(id, t, s, at, dur = 7) { if (this.said.has(id)) return false; this.said.add(id); this.tip = { t, s, at }; this.tipT = dur; return true; }
  update(dt) {
    const g = this.g, h = g.self, v = g.v;
    if ((this.wait -= dt) > 0) return; const step = 0.25 - this.wait; this.wait = 0.25;
    if (this.on) {
      const S = this.steps(); this.t += step;
      while (this.i < S.length && (S[this.i].done() || this.t > (S[this.i].max || 1e9))) { if (S[this.i].done() && this.t > 0.5) g.sfx('shimmer', { v: 0.6 }); this.i++; this.t = 0; }
      if (this.i >= S.length) { this.on = false; this.cur = null; g.app.guideDone(); return; }
      const s = S[this.i];
      // urgent danger outranks the lesson
      if (!h.dead && h.hp < h.max * 0.3) { this.cur = { t: 'Fall back and heal', s: this.healText(), at: MAP.fountains[g.team] }; return; }
      this.cur = { t: s.t, s: s.s, at: s.at?.() };
      return;
    }
    if (!g.app.prefs.hints) { this.cur = null; return; }
    if (this.tip && (this.tipT -= step) <= 0) this.tip = null;
    const ek = v.kings[1 - g.team], mk = v.kings[g.team];
    if (!h.dead) {
      if (h.hp < h.max * 0.25 && Math.hypot(h.x - MAP.fountains[g.team].x, h.z - MAP.fountains[g.team].z) > 8) this.say('heal', 'Badly hurt', this.healText(), null, 5);
      if (ek.exposed) this.say('siege', 'The King is exposed', 'Give check from the gold squares. Trap the King with no escape to win.', ek, 9);
      if (mk.exposed) this.say('defend', 'Guard your King', 'Stand in an attacker’s line to block check, or drive them out of the court.', mk, 8);
      if (v.bossIn === 0 && h.lvl >= 6) this.say('boss', 'The Automaton stirs', `Ping it (${g.app.touch ? 'pin button' : keyName(keyFor(g.app.prefs, 'ping'))}) to bring allies. Its core empowers your whole court.`, MAP.pit, 8);
      const r = g.recommend(); if (r >= 0 && !h.autoBuy && h.gold > ITEMS[r].cost + 600) this.say('spend' + ((v.t / 120) | 0), 'Your purse is heavy', 'Spend gold on items to keep up.', null, 5);
      if (g.idleT > F.hintIdleSec && v.t > 20) { g.idleT = 0; this.said.delete('idle'); this.say('idle', 'Where next?', ek.exposed ? 'Join the assault on the enemy King.' : 'Help your pawns push down the nearest tower.', ek.exposed ? ek : this.frontTower(), 7); }
      const tw = v.towers.find(t => t.team !== g.team && !t.dead && t.target === h.id); if (tw) this.say('dive', 'Tower fire!', 'Towers hit harder with every shot. Step out of the ring.', null, 4);
    }
    this.cur = this.tip;
  }
  healText() { return this.g.app.touch ? 'Retreat, then tap Recall to return to your fountain.' : `Retreat and press ${keyName(keyFor(this.g.app.prefs, 'recall'))} to recall to your fountain.`; }
}
