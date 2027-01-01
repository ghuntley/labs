// Opening objectives for new players, and gentle advice afterwards.
import { HEROES, ITEMS } from '../core/data.js';
import { MAP, LANE_NAMES, lanePoint, laneLength } from '../core/map.js';
import { F } from './tuning.js';
import { R } from '../core/rules.js';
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
    const inc = `+${g.v.inc}s`;
    return [
      { t: `Beat the clock`, s: `Your clock is on the left. If it hits 0:00 you lose. ${T ? 'Use the stick or tap the ground' : `${g.app.prefs.leftMove ? 'Click' : 'Right-click'} or use the arrow keys`} to take the ${LANE_NAMES[g.self.lane]} lane.`, at: () => this.lanePos(0.36), done: () => { const p = this.lanePos(0.36); return Math.hypot(p.x - g.pos.x, p.z - g.pos.z) < 6 || g.v.t > 20; } },
      { t: 'Spend your gold', s: T ? 'Tap Quick buy when it appears, or open the shop with your gold. The clock keeps running.' : `Press ${k('buy')} to quick buy, or ${k('shop')} for the shop. The clock keeps running.`, done: () => g.self.items.length > 0, max: 15 },
      { t: 'Last-hit enemy pawns', s: `${T ? 'Tap the pawn button or an enemy pawn' : 'Click an enemy pawn'} to strike. The killing blow pays gold, and every ${R.pawnsPerInc} add ${inc} to your clock. (${Math.min(2, g.self.lh)}/2)`, done: () => g.self.lh >= 2, max: 25 },
      { t: `Unleash ${d.abilities[0].name}`, s: T ? 'Tap an ability to fire at the best target, or drag from it to aim.' : `Point at a foe and press ${k('a0')}, ${k('a1')} or ${k('a2')}. Hover an icon to read it.`, done: () => g.stats.casts > 0, max: 20 },
      { t: d.gambit.name, s: `${T ? 'Tap or drag the square button' : `Aim and press ${k('gambit')}`} to move like a ${d.name.toLowerCase()}. Land on an enemy champion for ${inc} on your clock.`, done: () => g.stats.gambits > 0, max: 20 },
      { t: 'Seize tempo', s: 'Capture a champion or topple a tower. Your clock stops and theirs runs twice as fast. Push with your pawns.', at: () => this.frontTower(), done: () => g.v.towers.some(t => t.team !== g.team && t.dead), max: 60 },
      { t: 'Checkmate the King', s: 'Fell an inner tower to expose the King. Stand on gold squares to give check, and cut off every escape before your flag falls.', at: () => (g.v.kings[1 - g.team].exposed ? g.v.kings[1 - g.team] : this.frontTower()), done: () => false, max: 15 },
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
      if (v.kings[1 - g.team].exposed && this.i < S.length - 1) { this.i = S.length - 1; this.t = 0; }
      this.cur = { t: s.t, s: s.s, at: s.at?.() };
      return;
    }
    if (!g.app.prefs.hints) { this.cur = null; return; }
    if (this.tip && (this.tipT -= step) <= 0) this.tip = null;
    const ek = v.kings[1 - g.team], mk = v.kings[g.team];
    if (!h.dead) {
      if (h.hp < h.max * 0.25 && Math.hypot(h.x - MAP.fountains[g.team].x, h.z - MAP.fountains[g.team].z) > 8) this.say('heal', 'Badly hurt', this.healText(), null, 5);
      const mine = v.clock[g.team], theirs = v.clock[1 - g.team];
      if (v.trouble && mine < theirs) this.say('hurry', 'Your flag is falling', 'Storm their King now. Holding check stops your clock.', ek, 8);
      else if (v.trouble) this.say('hold', 'You lead on time', 'Guard your King until their flag falls, or finish theirs.', mk, 7);
      else if (ek.exposed) this.say('siege', 'The King is exposed', 'Give check from the gold squares. While you hold check, their clock races.', ek, 8);
      else if (mk.exposed) this.say('defend', 'Guard your King', 'Stand in an attacker’s line to block check, or drive them out of the court.', mk, 7);
      if (!v.trouble && theirs - mine > 15) this.say('behind', 'Behind on the clock', 'Take a champion, a tower or a rune to win time back.', this.frontTower(), 6);
      if (v.bossIn === 0 && h.lvl >= 6) this.say('boss', 'The Automaton stirs', `Ping it (${g.app.touch ? 'pin button' : keyName(keyFor(g.app.prefs, 'ping'))}) to bring allies. Its core pays a pile of time.`, MAP.pit, 7);
      const r = g.recommend(); if (r >= 0 && !h.autoBuy && h.gold > ITEMS[r].cost + 600) this.say('spend' + ((v.t / 60) | 0), 'Your purse is heavy', 'Spend gold on items to keep up.', null, 5);
      if (g.idleT > F.hintIdleSec && v.t > 10) { g.idleT = 0; this.said.delete('idle'); this.say('idle', 'The clock is ticking', ek.exposed ? 'Join the assault on the enemy King.' : 'Help your pawns push down the nearest tower.', ek.exposed ? ek : this.frontTower(), 7); }
      const tw = v.towers.find(t => t.team !== g.team && !t.dead && t.target === h.id); if (tw) this.say('dive', 'Tower fire!', 'Towers hit harder with every shot. Step out of the ring.', null, 4);
    }
    this.cur = this.tip;
  }
  healText() { return this.g.app.touch ? 'Retreat, then tap Recall to return to your fountain.' : `Retreat and press ${keyName(keyFor(this.g.app.prefs, 'recall'))} to recall to your fountain.`; }
}
