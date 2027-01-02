// Shared shape of every mission. Logic lives in core/, drawing in js/.
import { rng, clamp } from './util.js';
import { T } from './tuning.js';

export class Mission {
  constructor(def, o = {}) {
    this.def = def; this.kind = def.kind; this.arg = def.arg || ''; this.o = o;
    this.r = rng((def.seed || 1) + (o.attempt || 0) * 101);
    this.easy = !!o.easy; this.t = 0; this.status = 'play'; this.reason = ''; this.events = [];
    this.mistakes = 0; this.hints = 0; this.bonus = 0; this.rev = 0; this.idle = 0; this.title = ''; this.help = ''; this.view = 'desk';
  }
  get over() { return this.status !== 'play'; }
  emit(type, d = {}) { if (this.events.length < 200) this.events.push({ type, ...d }); }
  touch() { this.rev++; }
  good(d) { this.idle = 0; this.emit('good', d); this.touch(); }
  bad(d) { this.mistakes++; this.emit('bad', d); this.touch(); }
  deny() { this.emit('deny'); }
  win() { if (this.over) return; this.status = 'won'; this.emit('win'); this.touch(); }
  lose(reason) { if (this.over) return; this.status = 'lost'; this.reason = reason; this.emit('lose'); this.touch(); }
  update(dt, input) { if (this.over) return; this.t += dt; this.idle += dt; this.tick(dt, input || {}); }
  tick() {}
  act(name, ...a) { if (this.over || !this.ops?.[name]) return false; const r = this.ops[name].apply(this, a); this.touch(); return r !== false; }
  // A hint costs points but always moves the puzzle forward.
  hint() { if (this.over || !this.solve) return false; this.hints++; this.idle = 0; this.emit('hint'); this.solve(true); this.touch(); return true; }
  get wantsHint() { return !!this.solve && (this.idle > T.hintAfterS || this.mistakes >= T.hintAfterFails + this.hints * 2); }
  get progress() { return this.status === 'won' ? 1 : 0; }
  get score() {
    if (this.status !== 'won') return 0;
    return Math.max(100, Math.round(T.ptsMission + this.bonus - Math.min(250, this.mistakes * 25) - Math.min(200, this.hints * 50)));
  }
  get stars() { const s = this.score - this.bonus; return this.status !== 'won' ? 0 : s >= T.ptsMission - 50 ? 3 : s >= T.ptsMission - 150 ? 2 : 1; }
  // autopilot for tests and demonstrations
  auto(dt) { this.autoT = (this.autoT || 0) - dt; if (this.autoT <= 0 && !this.over) { this.autoT = this.o.autoGap ?? 0.25; this.solve?.(); this.touch(); } return {}; }
}
export const pct = (a, b) => clamp(b ? a / b : 0, 0, 1);
