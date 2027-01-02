// What every challenge shares: state, events, scoring and easing after failure.
import { T, FEEL } from './tuning.js';
import { rng, hashStr, clamp } from './util.js';

export const IDLE = { mx: 0, my: 0, a: false, b: false, aP: false, bP: false, pick: -1, nav: null, at: null };

export class Challenge {
  constructor(kind, level, o = {}) {
    this.kind = kind; this.level = level; this.o = o;
    this.r = rng(o.seed ?? hashStr(kind + level));
    this.t = 0; this.state = 'play'; this.score = 0; this.events = []; this.why = ''; this.endT = 0; this.stop = 0; this.slow = 0;
    // `hard` scales pressure: gentler with assist and after each failure.
    this.hard = (o.assist ? T.assist : 1) * (1 - (FEEL.adapt ? Math.min(T.adaptMax, (o.fails || 0) * T.adaptPerFail) : 0));
    this.easy = 1 / this.hard;
  }
  emit(type, o = {}) { this.events.push({ type, ...o }); }
  add(n) { this.score += Math.round(n * (this.o.surge?.() ? T.surgeScore : 1)); }
  win() { if (this.state !== 'play') return; this.state = 'won'; this.endT = 0; if (FEEL.slowMo) this.slow = T.slowMoSec; this.emit('win'); }
  lose(why) { if (this.state !== 'play') return; this.state = 'lost'; this.why = why; this.endT = 0; this.emit('lose', { why }); }
  freeze(ms) { if (FEEL.hitStop) this.stop = Math.max(this.stop, ms / 1000); }
  step(dt, inp = IDLE) {
    if (this.state !== 'play') { this.endT += dt; this.after?.(dt); return; }
    if (this.stop > 0) { this.stop -= dt; if (FEEL.buffer && (inp.aP || inp.bP)) this.kept = { aP: inp.aP || this.kept?.aP, bP: inp.bP || this.kept?.bP }; return; }
    if (this.kept) { inp = { ...inp, aP: inp.aP || this.kept.aP, bP: inp.bP || this.kept.bP }; this.kept = null; }
    if (this.slow > 0) { this.slow -= dt; dt *= T.slowMoScale; }
    this.t += dt; this.tick(dt, inp);
  }
  get progress() { return 0; }
  hud() { return { bars: [], count: null }; }
}

// Picks the candidate that lies most nearly in a direction from a point.
export function toward(list, from, dx, dy, pos = c => c) {
  let best = null, bs = 1e9; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
  for (const c of list) {
    const p = pos(c), x = p.x - from.x, y = p.y - from.y, d = Math.hypot(x, y); if (d < 1e-6) continue;
    const dot = (x * dx + y * dy) / d; if (dot < 0.5) continue;
    const s = d * (2.2 - dot * 1.6); if (s < bs) { bs = s; best = c; }
  }
  return best;
}
export const pct = v => clamp(v, 0, 1);
