// What every challenge in the story shares.
import { T, FEEL } from './tuning.js';
import { rng, hashStr } from './util.js';

export class Engine {
  constructor(g, def) {
    this.g = g; this.def = def; this.cfg = def.cfg; this.kind = def.engine;
    this.r = rng(hashStr(def.id) + g.fails * 31);
    this.D = g.diff;
    this.ease = FEEL.adaptive ? Math.min(0.45, g.fails * 0.15) : 0;
    this.lenient = this.D.window * (1 + this.ease);
    this.drain = this.D.drain * (1 - this.ease);
    this.pace = this.D.pace * (1 - this.ease * 0.5);
    this.t = 0; this.progress = 0; this.over = null; this.misses = 0; this.streak = 0;
  }
  get boost() { return this.g.courage > 0 ? 1 + T.courageBoost : 1; }
  emit(type, o) { this.g.emit(type, o); }
  win() { if (this.over) return; this.over = 'won'; this.progress = 1; this.signal('end'); this.signal('win'); }
  lose(why) { if (this.over || this.g.god) return; this.over = 'lost'; this.why = why; }
  good(n, why, perfect) { this.streak++; this.g.add(n, why); if (perfect) this.g.stats.perfect++; }
  bad() { this.streak = 0; this.misses++; }
  aid() {}
  // A story beat tied to something that happened in play. Each fires once.
  signal(n) { (this.fired ||= new Set()); if (this.fired.has(n)) return; this.fired.add(n); this.g.signal?.(n); }
}

