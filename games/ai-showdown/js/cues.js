// Maps simulation events to sound cues. Shared by live play and capture.
import { ITEMS, TOKEN, GOLD, CELL, REVIEW, RAIL, ESSAY, tierOf } from './rules.js';
import { T, FX } from './tuning.js';

export class Cues {
  constructor() { this.streak = 0; this.last = -9; this.n = 0; this.clinks = 0; this.clinkAt = -9; this.seen = {}; }
  once(k, t, gap) { if (t - (this.seen[k] ?? -9) < gap) return false; this.seen[k] = t; return true; }
  // Returns [name, variant, gain, pan, duck?] tuples.
  map(e, m, me) {
    const out = [], mine = me && e.id === me.id, t = e.t ?? m.t;
    const pan = e.x === undefined ? 0 : Math.max(-0.7, Math.min(0.7, (e.x / T.arenaW - 0.5) * 1.2));
    const g = mine || !me ? 1 : 0.35;
    const add = (name, v = 0, gain = 1, duck = false) => out.push([name, v, gain, pan, duck]);
    this.n++;
    switch (e.type) {
      case 'count': if (e.n === 0) add('go', 0, 1, true); else if (e.n <= 3) add('count'); break;
      case 'grab':
        if (!mine && me && e.k !== GOLD) { if (this.once('og', t, 0.12)) add('grab', 2, 0.25); break; }
        if (t - this.last > FX.streakResetSec + 0.6) this.streak = 0;
        this.last = t;
        if (e.k === TOKEN) add('token', Math.min(7, this.streak++ % 8), g);
        else if (e.k === GOLD) add('gold', 0, mine ? 1 : 0.6, true);
        else if (e.k === CELL) add('cell', 0, g);
        else {
          if (this.once('g', t, 0.03)) add('grab', Math.min(10, this.streak++), g);
          const p = m.player(e.id), sh = p?.mods.tierShift ?? 0;
          if (!e.beam && e.tier > tierOf(e.load - ITEMS[e.k].load, sh)) add('tier', e.tier, g);
        }
        break;
      case 'goldSoon': add('goldSoon'); break;
      case 'shower': add('rocket'); add('hypeFull', 0, 0.6); break;
      case 'boost': if (mine || this.once('ob', t, 0.2)) add('boost', this.n % 3, g); break;
      case 'refuse': if (mine && this.once('no', t, 0.25)) add('nope'); break;
      case 'charged': if (mine) add('charged'); break;
      case 'pad': if (!e.team) add('pad', 0, g); break;
      case 'bank': add('bank', Math.min(3, e.tier + (e.sync ? 1 : 0)), mine || !me ? 1 : 0.5, mine && e.tier >= 2); break;
      case 'courier': add('rocket', 0, g); break;
      case 'rbank': if (e.boss) add('rbank'); break;
      case 'post': add('post', this.n % 3, g); break;
      case 'distract': add(e.broke ? 'broke' : 'distract', 0, mine || !me ? 1 : 0.5, !!e.broke); break;
      case 'dispel': add('pop', 0, g); break;
      case 'snag': add('snag', 0, mine || !me ? 1 : 0.5); break;
      case 'caught': add('caught', 0, mine || !me ? 1 : 0.4, mine); break;
      case 'shield': add('shield'); break;
      case 'dodge': if (mine || !me) add('dodge'); break;
      case 'rescue': add('rescue'); break;
      case 'warn': if (this.once('w' + e.k, t, 0.5)) add('warn' + e.k); break;
      case 'fire':
        if (e.k === REVIEW && this.once('st', t, 0.08)) add('stamp', 0, 0.8);
        else if (e.k === RAIL) add('railUp');
        else if (e.k === ESSAY) add('roll');
        break;
      case 'insight': add('insight'); break;
      case 'hypeFull': add('hypeFull'); break;
      case 'viral': add('viral', 0, 1, true); break;
      case 'viralEnding': add('tick'); break;
      case 'surge': add('surge', 0, 1, true); break;
      case 'phase2': add('alarm', 0, 1, true); break;
      case 'end': add(e.winner === 0 ? 'win' : 'lose', 0, 1, true); break;
    }
    return out;
  }
  clink(t) {
    if (t - this.clinkAt > 0.6) this.clinks = 0;
    if (t - this.clinkAt < 0.035) return null;
    this.clinkAt = t;
    return ['clink', Math.min(10, this.clinks++), 0.8, -0.4];
  }
}
