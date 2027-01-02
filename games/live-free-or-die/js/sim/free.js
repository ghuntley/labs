// The Open Frontier: an eight-minute shift in a shared system, outside the story. Crews build their own
// arrays, feed one common great work and face the same raids.
import { Industry } from './industry.js';
import { meter, num } from './base.js';

const NAMES = ['Vesta Minor', 'Hesper', 'Kestrel', 'Tamarack', 'Lodestone', 'Brimstone', 'Halcyon', 'Cinderella', 'Old Ironsides', 'Rimefall'];
const MIX = [{ metal: 0.75, fuel: 0.22, pgm: 0.03 }, { fuel: 0.85, metal: 0.15 }, { metal: 0.9, pgm: 0.1 }, { carbon: 0.7, fuel: 0.3 }, { metal: 0.85, pgm: 0.15 }, { fuel: 0.6, carbon: 0.4 }];

export function frontier(seed = 1) {
  let s = seed >>> 0; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  return { kind: 'industry', set: seed % 2 ? 'system' : 'wolfsys', par: 420, time: 480, goal: 'Grow the richest array you can before the shift ends.', home: 'Frontier array',
    res: { cr: 1000, metal: 200, pgm: 10, fuel: 200, carbon: 0 }, have: { mirrors: 30, collector: 3, tug: 3 }, goods: ['metal', 'pgm', 'fuel', 'carbon'], income: 5, rate: 1.8, sun: 1.2, botBeams: 8,
    builds: ['mirrors', 'collector', 'tug', 'refinery', 'lens', 'depot', 'guard'], start: [[0, 2, 2], [1, 1, 1]], raids: { first: 90, every: 75, n: 1, max: 4, hp: 1.3, dmg: 10 },
    rocks: MIX.map((mix, i) => [NAMES[(i + seed) % NAMES.length], 1 + i * 0.2, i * 1.05 + r() * 0.5, 900 + Math.round(r() * 900), mix, i < 3]),
    projects: [{ name: 'Trade station', text: 'Steady income from passing freighters.', cost: { cr: 600, metal: 300, carbon: 100 }, work: 40, gives: { income: 12 }, orbit: 0.8, ang: 2.8, look: 'yard' },
      { name: 'Great mirror', text: 'Sells power across the system.', cost: { cr: 1200, metal: 700, pgm: 25 }, work: 100, beam: true, gives: { income: 25 }, orbit: 0.75, ang: 4.6, look: 'mirror' },
      { name: 'Battle station', text: 'A fortress shell of your own.', cost: { cr: 2500, metal: 1500, pgm: 60, carbon: 300 }, work: 180, beam: true, after: 1, gives: { guard: 2 }, orbit: 2.3, ang: 3.6, look: 'shell' }],
    goals: [{ k: 'made', what: 'cr', need: 4000, text: 'Earn 4,000 credits' }, { k: 'beams', need: 10, text: 'Ten working beams' }, { k: 'project', i: 1, text: 'Great mirror' }] };
}

export class Frontier extends Industry {
  constructor(id, def, o) { super(id, def, o); this.limit = def.time; this.given = 0; this.shared = null; this.won_ = false; }
  get worth() { return Math.round(this.made.cr + this.made.metal * 2 + this.made.pgm * 30 + this.made.carbon * 4 + this.beams * 150 + this.projects.filter(p => p.done >= 1).length * 1500 + this.given * 4); }
  // The shift always runs its full length.
  win(q) { if (this.ending) return super.win(q); if (!this.won_) { this.won_ = true; this.say('Every contract met. Keep building until the shift ends.', 'good'); this.sfx('fanfare'); } }
  timeout() { this.end(); }
  end() {
    if (this.over) return;
    const w = this.worth; this.ending = true; this.stats.Worth = num(w);
    super.win(Math.min(1, w / 30000)); this.score = Math.min(1_000_000, w); this.events[this.events.length - 1].score = this.score;
  }
  lose(why) { this.say(why, 'bad'); this.end(); }
  command(id, arg) {
    if (id === 'give') {
      if (this.res.metal < 50) return this.deny('The common work takes 50 metal at a time.');
      this.res.metal -= 50; this.given += 50; this.earn(80); this.sfx('build'); this.emit('given', { n: 2 }); this.emit('shared'); return;
    }
    if (id === 'end') { if (!this.sure) { this.sure = true; this.say('Press again to end the shift early.'); return; } this.end(); return; }
    this.sure = false; return super.command(id, arg);
  }
  // A raid called by the hub replaces the local one.
  callRaid(n) { if (this.over) return; this.raidT = 0.01; this.warned = true; this.extra = n; }
  raids(dt) {
    if (this.shared) { if (this.extra) { this.raidT = 0; this.extra = 0; } else if (this.raidT < 20) this.raidT = 20; }
    super.raids(dt);
  }
  hud() {
    const h = super.hud();
    h.goals.unshift(meter('Worth', this.worth / 30000, num(this.worth), 'gold'));
    if (this.tab === 'build') {
      h.actions.unshift({ id: 'give', label: 'Supply the common work', sub: '50 metal → 80 cr and shared progress', off: this.res.metal < 50, tone: 'card' });
      h.actions.push({ id: 'end', label: this.sure ? 'Really end the shift' : 'End shift', sub: 'Bank your worth now' });
    }
    return h;
  }
  pose() { const t = this.rocks.find(r => r.beams) || this.projects.find(p => p.beams); return { x: t ? t.x : 0, y: 0, z: t ? t.z : 0, yaw: 0 }; }
}
