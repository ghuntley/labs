// Interrogation, deduction and psychic rites.
import { T } from './tuning.js';
import { clamp, rng } from './util.js';

// ------------------------------------------------------------------ interrogation
export const LEVERS = {
  proof: { name: 'Evidence', icon: '◆', rad: 0 },
  will: { name: 'The Will', icon: '◉', rad: 0.5 },
  seal: { name: 'Authority', icon: '✠', rad: 0 },
  guile: { name: 'Guile', icon: '◐', rad: 0.5 },
  mercy: { name: 'Mercy', icon: '○', rad: -0.5 },
};
// Each guard is broken by one approach and hardened by another.
export const GUARDS = {
  defiant: { name: 'Defiant', tell: 'Jaw set, daring you to push.', weak: 'will', hard: 'mercy', ok: 'seal' },
  afraid: { name: 'Afraid', tell: 'Hands shaking. Eyes on the door.', weak: 'mercy', hard: 'will', ok: 'proof' },
  lying: { name: 'Lying', tell: 'The story comes too smoothly.', weak: 'proof', hard: 'guile', ok: 'will' },
  proud: { name: 'Proud', tell: 'Looks down at you, sure of their station.', weak: 'seal', hard: 'proof', ok: 'guile' },
  guarded: { name: 'Guarded', tell: 'Weighing every word before speaking.', weak: 'guile', hard: 'seal', ok: 'mercy' },
};
const BY_WEAK = Object.fromEntries(Object.entries(GUARDS).map(([k, g]) => [g.weak, k]));

export class Probe {
  constructor(beat, o = {}) {
    this.R = rng(o.seed ?? beat.goal); this.o = o;
    this.levers = beat.levers.map((l, i) => ({ ...l, i, used: false }));
    this.n = this.levers.length;
    this.resolve = 100; this.per = 100 / Math.max(1, this.n * 0.75);
    this.tension = 0; this.score = 0; this.rad = 0; this.trust = 0; this.done = false; this.broken = false; this.good = 0; this.locked = false;
    this.mult = o.insight || 1; this.canForce = o.canForce !== false;
    this.nextGuard();
  }
  get left() { return this.levers.filter(l => !l.used); }
  nextGuard() {
    const left = this.left; if (!left.length) { this.guard = null; return; }
    // Usually offer a real opening; sometimes make the player manage without one.
    const kinds = [...new Set(left.map(l => l.k))];
    this.guard = this.R.chance(0.75) || this.n <= 2 ? BY_WEAK[this.R.pick(kinds)] : this.R.pick(Object.keys(GUARDS));
  }
  rate(k) { const g = GUARDS[this.guard]; return k === g.weak ? 'good' : k === g.hard ? 'bad' : 'ok'; }
  // focus: 0..1 quality of the timing press (1 perfect)
  use(i, focus = 0.5) {
    const l = this.levers[i]; if (!l || l.used || this.done || this.locked) return null;
    l.used = true;
    const r = this.rate(l.k), base = { good: 1.25, ok: 0.85, bad: 0.45 }[r];
    const dmg = this.per * base * (GUARDS[this.guard].ok === l.k ? 1.15 : 1) * (0.75 + focus * 0.5);
    this.resolve = Math.max(0, this.resolve - dmg);
    this.tension = clamp(this.tension + (r === 'bad' ? T.probeTension * 1.4 : r === 'ok' ? T.probeTension * 0.4 : -10) + (focus < 0.3 ? 10 : 0), 0, 100);
    if (r === 'good') this.good++;
    const pts = Math.round({ good: 120, ok: 70, bad: 25 }[r] * (0.6 + focus * 0.6) * this.mult);
    this.score += pts; this.rad += LEVERS[l.k].rad * 0.5; if (l.k === 'mercy') this.trust += 0.5;
    return this.after({ l, r, pts, focus });
  }
  calm() { if (this.done) return null; this.tension = Math.max(0, this.tension - T.probeCalm - (this.locked ? 20 : 0)); const was = this.locked; this.locked = false; this.nextGuard(); return { calmed: true, was }; }
  // Tear the answer out. Certain, and it costs.
  force() {
    if (this.done || !this.canForce) return null;
    const l = this.left[0]; l.used = true; this.locked = false;
    this.resolve = Math.max(0, this.resolve - this.per * 1.6); this.tension = Math.max(0, this.tension - 30);
    this.rad += T.radProbe; this.trust -= 1; this.forced = (this.forced || 0) + 1;
    const pts = Math.round(60 * this.mult); this.score += pts;
    return this.after({ l, r: 'forced', pts, focus: 1 });
  }
  after(res) {
    if (this.resolve <= 0.5 && !this.broken) { this.broken = true; res.broke = true; const b = Math.round(150 * this.mult); this.score += b; res.pts += b; }
    if (!this.left.length) { this.done = true; res.done = true; }
    else {
      if (this.tension >= 100) { this.locked = true; res.locked = true; }
      this.nextGuard();
    }
    return res;
  }
  // Once broken, the rest spills out as a confession.
  confess() { const rest = this.left; rest.forEach(l => { l.used = true; }); this.done = true; return rest; }
}

// ------------------------------------------------------------------ deduction
export class Deduce {
  constructor(qs, o = {}) {
    const R = rng(o.seed ?? qs[0].q);
    this.qs = qs.map(q => ({ ...q, opts: R.shuffle(q.a.map((t, i) => ({ t, ok: i === 0, out: false }))) }));
    this.i = 0; this.score = 0; this.misses = 0; this.total = 0; this.mult = o.insight || 1; this.solved = false;
  }
  get q() { return this.qs[this.i]; }
  get done() { return this.i >= this.qs.length; }
  answer(k) {
    const q = this.q; if (!q || this.solved) return null; const o = q.opts[k]; if (!o || o.out) return null;
    if (o.ok) { this.solved = true; const pts = Math.round(Math.max(50, T.deduceScore - this.misses * T.deducePenalty) * this.mult); this.score += pts; return { ok: true, pts, why: q.why }; }
    o.out = true; this.misses++; this.total++; return { ok: false };
  }
  next() { if (this.solved) { this.i++; this.solved = false; this.misses = 0; } return !this.done; }
}

// ------------------------------------------------------------------ rites
// hold: keep a drifting needle inside the ward.  pulse: strike as the ring closes.  seq: repeat the cipher.
export const RITE_KIND = { resist: 'hold', read: 'hold', seance: 'trace', bind: 'pulse', ward: 'pulse', glossia: 'seq', hack: 'seq' };
export const RITE_TEXT = {
  resist: ['Resist', 'Hold your mind inside the ward.'], read: ['Read the mind', 'Keep your focus on the fleeing thought.'],
  seance: ['Auto-séance', 'Follow the echo as it drifts.'], bind: ['Bind', 'Seal each rune as the ring closes.'],
  ward: ['Ward', 'Speak each word as the ring closes.'], glossia: ['Cipher', 'Repeat the cipher in order.'], hack: ['Override', 'Repeat the override sequence.'],
};
export const GLYPHS = ['I', 'II', 'III', 'IV'];

export class Rite {
  constructor(beat, o = {}) {
    this.mode = RITE_KIND[beat.mode] ? beat.mode : 'resist'; this.kind = RITE_KIND[this.mode];
    this.steps = beat.clues?.length ? beat.clues : [{ t: beat.goal, d: '' }];
    this.R = rng(o.seed ?? beat.goal); this.ease = (o.ease || 1) * (o.quick ? 3 : 1); this.quick = !!o.quick;
    this.i = -1; this.score = 0; this.t = 0; this.events = []; this.done = false; this.misses = 0;
    this.next();
  }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  get step() { return this.steps[this.i]; }
  next() {
    this.i++;
    if (this.i >= this.steps.length) { this.done = true; this.emit('done'); return; }
    this.fill = 0; this.pause = 0; this.st = 0; this.skipped = false;
    if (this.kind === 'hold' || this.kind === 'trace') { this.x = 0; this.v = 0; this.zone = 0; this.y = 0; this.zy = 0; this.ph = this.R.range(0, 10); }
    if (this.kind === 'pulse') { this.need = this.quick ? 1 : 3; this.got = 0; this.ring = 0; this.period = T.riteBeatMs / 1000 * (1.25 - Math.min(0.3, this.i * 0.06)); }
    if (this.kind === 'seq') { const n = this.quick ? 2 : Math.min(6, T.riteSeqLen - 1 + this.i); this.seq = Array.from({ length: n }, () => this.R.int(0, 3)); this.pos = 0; this.show = 0; this.showing = true; }
    this.emit('step', { i: this.i });
  }
  complete(bonus = 0) { const pts = 80 + bonus; this.score += pts; this.pause = this.quick ? 0.2 : 1.6; this.emit('sealed', { i: this.i, pts }); }

  // input: { x, y, hold }
  update(dt, inp = {}) {
    if (this.done) return;
    this.t += dt; this.st += dt;
    if (this.pause > 0) { this.pause -= dt; if (this.pause <= 0) this.next(); return; }
    const w = T.riteZone * Math.min(1.6, this.ease) * (this.quick ? 3 : 1);
    this.w = w;
    if (this.kind === 'hold') {
      // the needle is shoved about; the player counters it
      this.ph += dt;
      const gust = Math.sin(this.ph * 1.3) * 0.6 + Math.sin(this.ph * 2.9 + 1) * 0.4 + Math.sin(this.ph * 0.7) * 0.5;
      this.zone = Math.sin(this.ph * 0.5) * 0.35;
      const ctl = inp.target != null ? clamp((inp.target - this.x) * 4, -1, 1) : inp.x || 0;
      this.v += (gust * T.riteDriftPerSec * 2.2 / Math.min(this.ease, 1.5) + ctl * 4.2) * dt; this.v *= Math.exp(-2.2 * dt);
      this.x = clamp(this.x + this.v * dt + gust * 0.25 * dt, -1, 1);
      this.inside = Math.abs(this.x - this.zone) < w;
      this.track(dt);
    } else if (this.kind === 'trace') {
      this.ph += dt * 0.7;
      this.zone = Math.sin(this.ph * 1.1) * 0.6; this.zy = Math.sin(this.ph * 1.7 + 1) * 0.45;
      if (inp.tx != null) { this.x += (inp.tx - this.x) * (1 - Math.exp(-12 * dt)); this.y += (inp.ty - this.y) * (1 - Math.exp(-12 * dt)); }
      else { this.x = clamp(this.x + (inp.x || 0) * 1.6 * dt, -1, 1); this.y = clamp(this.y + (inp.y || 0) * 1.6 * dt, -1, 1); }
      this.inside = Math.hypot(this.x - this.zone, this.y - this.zy) < w * 1.5;
      this.track(dt);
    } else if (this.kind === 'pulse') {
      this.ring += dt / this.period;
      if (this.ring > 1 + this.win / this.period) { this.ring = 0; this.miss(); }
    } else if (this.kind === 'seq' && this.showing) {
      this.show += dt / 0.6;
      if (this.show >= this.seq.length + 0.3) { this.showing = false; this.emit('yourTurn'); }
    }
  }
  get win() { return T.riteWindowMs / 1000 * Math.min(this.ease, 2); }
  get lit() { return this.showing && this.show % 1 < 0.7 ? this.seq[Math.floor(this.show)] ?? -1 : -1; }
  track(dt) {
    // failing only slows; after a while the ward widens on its own
    const help = 1 + Math.max(0, this.st - 8) * 0.15;
    this.fill = clamp(this.fill + (this.inside ? T.riteFillPerSec * 0.8 * this.ease * help : (this.st > 12 ? 0.08 : -0.12)) * dt, 0, 1);
    if (this.fill >= 1) this.complete(this.st < 5 ? 40 : 0);
  }
  miss() { this.misses++; this.emit('miss'); if (this.kind === 'pulse') { this.slips = (this.slips || 0) + 1; if (this.slips >= 4) { this.slips = 0; this.got++; this.fill = this.got / this.need; if (this.got >= this.need) this.complete(); } } }
  strike() {
    if (this.done || this.pause > 0) { if (this.pause > 0 && this.pause < 1.2) { this.pause = 0.001; this.skipped = true; } return; }
    if (this.kind !== 'pulse') return;
    const err = Math.abs(1 - this.ring) * this.period;
    if (err <= this.win || this.quick) {
      const perfect = err <= T.ritePerfectMs / 1000; this.got++; this.fill = this.got / this.need; this.ring = 0;
      this.score += perfect ? 30 : 10; this.emit('pulse', { perfect });
      if (this.got >= this.need) this.complete(perfect ? 40 : 0);
    } else { this.ring = 0; this.miss(); }
  }
  glyph(g) {
    if (this.kind !== 'seq' || this.done || this.pause > 0 || this.showing) return;
    if (this.seq[this.pos] === g) { this.pos++; this.fill = this.pos / this.seq.length; this.emit('glyph', { g }); if (this.pos >= this.seq.length) { this.complete(this.slips ? 0 : 40); this.slips = 0; } }
    else { this.slips = (this.slips || 0) + 1; this.miss(); this.pos = 0; this.fill = 0; this.show = 0; this.showing = true; if (this.slips >= 2 && this.seq.length > 2) this.seq.pop(); }
  }
}
