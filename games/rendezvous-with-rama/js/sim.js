// One beat of the story: speech queue, tasks, scoring and the fixed-step loop.
// Pure simulation; the view and the sound only read it.
import { T, FEEL } from './tuning.js';
import { clamp, rng, hashStr } from './util.js';
import { MODES } from './modes/index.js';

export const NO_INPUT = Object.freeze({ mx: 0, my: 0, lx: 0, ly: 0, up: 0, act: false, actP: false, alt: false, altP: false, run: false, pick: -1, px: null, py: null, drag: false });

// Reading time when a line has no audio.
export const readTime = t => clamp(1.2 + t.length * T.readSPerChar, 1.8, 14);

export class Game {
  constructor(beat, o = {}) {
    this.beat = beat; this.o = beat.o; this.mode = beat.mode;
    this.opts = o; this.fails = o.fails || 0;
    this.ease = (o.assist ? 1.5 : 1) * (FEEL.mercy ? 1 + Math.min(this.fails, T.failMercy) * 0.15 : 1);
    this.R = rng(hashStr(`${beat.i}:${beat.goal}`) + (o.seed || 0));
    this.t = 0; this.playT = 0; this.events = [];
    this.score = 0; this.stats = { tasks: 0, finds: 0, answers: 0, perfect: 0, wrong: 0 };
    this.tasks = beat.tasks.map((t, i) => ({ ...t, i, done: false, k: 0 }));
    this.radio = (beat.radio || []).map(r => ({ ...r, fired: false }));
    this.queue = []; this.line = null; this.lineT = 0; this.lineDur = 0; this.hold = false;
    this.choice = null; this.phase = 'intro'; this.done = false; this.failed = '';
    this.idleT = 0; this.hinted = false; this.progress = 0; this.boost = 0; this.endT = 0;
    this.fx = new Set(); this.buf = 0; this.order = [];
    this.dur = o.dur || (() => 0);
    this.keep = o.keep ?? true; // let every line play out
    this.manual = !!o.manual; this.heard = [];
    this.m = new MODES[beat.mode](this);
    if (o.resume) { this.restore(o.resume); return; }
    if (o.title && beat.ch.titleLine) this.say([beat.ch.titleLine], beat.mode === 'talk');
    // words left over from the previous beat of this chapter
    if (o.carry?.length) { this.say(o.carry, beat.mode === 'talk'); if (this.line && o.carryAt > 0) { this.lineT = o.carryAt; this.events.at(-1).at = o.carryAt; } }
    this.say(beat.intro, beat.mode === 'talk' || this.m.holdIntro);
    if (!this.queue.length) this.begin();
  }

  emit(type, d = {}) { this.events.push({ type, ...d }); }
  add(n, why) { n = Math.round(n); if (n <= 0) return; this.score = Math.min(T.maxScore, this.score + n); this.emit('score', { n, why }); }

  // ------------------------------------------------------------ speech
  // Lines before a choice in the same batch hold play so the question keeps its context.
  say(lines, hold = false) {
    if (!lines?.length) return;
    let last = -1; lines.forEach((l, i) => { if (l.q !== undefined) last = i; });
    const batch = lines.map((l, i) => ({ l, hold: hold || i <= last }));
    if (batch[0].hold && (this.line && !this.hold || this.queue.some(q => !q.hold))) {
      if (this.keep) { // finish what was being said before the question
        for (const q of this.queue) q.hold = true;
        if (this.line) this.hold = true;
      } else {
        for (const q of this.queue) if (q.l.fx) this.cue(q.l.fx);
        this.queue = this.queue.filter(q => q.hold);
        if (this.line && !this.hold) this.stopLine();
      }
    }
    // Effects that open a batch belong to the moment, however long the backlog.
    if (this.line || this.queue.length) while (batch.length && batch[0].l.fx) this.cue(batch.shift().l.fx);
    this.queue.push(...batch);
    this.pump();
  }
  stopLine() { if (this.line) this.emit('hush'); this.line = null; this.hold = false; }
  pump() {
    while (!this.line && !this.choice && this.queue.length) {
      const { l, hold, again } = this.queue.shift();
      if (l.fx) { this.cue(l.fx); continue; }
      if (again) { this.choice = again; this.hold = true; this.lineT = 0; this.emit('choice', { l, again: true }); return; }
      if (l.q !== undefined) {
        const order = l.a.map((_, i) => i);
        for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(this.R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
        this.choice = { l, order, tried: new Set(), hold }; this.hold = true; this.lineT = 0; this.heard.push(l);
        this.emit('choice', { l }); this.emit('line', { l, hold: true });
        return;
      }
      this.line = l; this.hold = hold; this.lineT = 0; this.heard.push(l);
      const d = this.dur(l);
      this.voiced = d > 0; this.lineDur = d > 0 ? d + T.lineGapS : readTime(l.t);
      this.emit('line', { l, hold });
    }
    if (!this.line && !this.choice) this.hold = false;
  }
  get busy() { return !!(this.line || this.choice || this.queue.length); }
  // Seconds of speech still waiting.
  get backlog() {
    let s = this.line ? Math.max(0, this.lineDur - this.lineT) : 0;
    for (const q of this.queue) if (q.l.t) s += this.dur(q.l) || readTime(q.l.t);
    return s;
  }
  // Journeys ease off a little while the story catches up.
  get pace() { return this.paceK ?? 1; }
  get blocked() { return !!this.choice || (this.hold && !!this.line); }
  advance() {
    if (this.choice || !this.line) return;
    this.stopLine(); this.pump(); this.afterSpeech();
  }
  // Skip ahead to the next question or the end of the queue.
  skip() {
    if (this.choice) return;
    this.stopLine();
    while (this.queue.length && !this.choice) {
      const q = this.queue[0];
      if (q.l.q !== undefined) { this.pump(); break; }
      this.queue.shift(); if (q.l.fx) this.cue(q.l.fx); else this.heard.push(q.l);
    }
    this.afterSpeech();
  }
  choose(i) {
    const c = this.choice; if (!c || c.tried.has(i) || !c.l.a[i]) return;
    const a = c.l.a[i];
    if (a.ok) {
      if (!c.tried.size) { this.stats.answers++; this.add(T.ptsAnswer, 'Insight'); }
      this.emit('right'); this.choice = null; this.hold = false;
      const hold = c.hold || this.mode === 'talk';
      this.queue.unshift(...a.r.map(l => ({ l, hold })));
      this.pump(); this.afterSpeech();
    } else {
      c.tried.add(i); this.stats.wrong++; this.emit('wrong', { i });
      // the reply plays, then the question returns
      this.choice = null; this.hold = false;
      this.queue.unshift(...a.r.map(l => ({ l, hold: true })), { l: c.l, hold: c.hold, again: c });
      this.pump();
    }
  }
  cue(fx) { this.fx.add(fx); this.m.cue?.(fx); this.emit('fx', { fx }); }
  afterSpeech() {
    if (this.phase === 'intro' && !this.blocked) this.begin();
  }
  begin() { if (this.phase !== 'intro') return; this.phase = 'play'; this.emit('begin'); if (this.mode === 'talk' || !this.tasks.length) this.wrap(); }

  // ------------------------------------------------------------ tasks
  task(id) { return this.tasks.find(t => t.id === id); }
  get required() { return this.tasks.filter(t => !t.opt); }
  get next() { return this.tasks.find(t => !t.opt && !t.done) || null; }
  open(t) { return !t.done && (t.opt || !this.seq || t === this.next); }
  get seq() { return this.m.seq ?? !!this.o.seq; }
  complete(t, { perfect = false, by = null } = {}) {
    if (typeof t === 'string') t = this.task(t);
    if (!t || t.done || (this.phase !== 'play' && !(t.opt && this.roam))) return false;
    t.done = true; t.k = 1; this.idleT = 0; this.hinted = false; this.order.push(t.i);
    if (t.opt) { this.stats.finds++; this.add(T.ptsFind, 'Discovery'); } else { this.stats.tasks++; this.add(T.ptsTask, t.label); }
    if (perfect) { this.stats.perfect++; this.add(T.ptsPerfect, 'Clean work'); }
    this.emit('task', { t, by });
    this.m.completed?.(t);
    // chatter from earlier tasks gives way, but keeps its cues
    if (!this.keep && !this.blocked && this.queue.length > 1) { for (const q of this.queue) if (q.l.fx) this.cue(q.l.fx); this.queue = this.queue.filter(q => q.hold); }
    this.say([...t.say, ...(t.after || [])], false);
    if (!this.next) this.wrap();
    return true;
  }
  // A crewmate in the same beat finished this task.
  share(i, by) {
    const t = this.tasks[i];
    if (!t || t.done || this.phase !== 'play' || !this.m.shareable) return false;
    if (this.seq && !t.opt && t !== this.next) return false;
    if (this.m.canShare && !this.m.canShare(t)) return false;
    return this.complete(t, { by });
  }
  wrap() {
    if (this.phase === 'end') return;
    this.phase = 'end'; this.progress = 1; this.endT = 0;
    for (const r of this.radio) if (!r.fired) { r.fired = true; if (this.keep) this.say(r.say, false); else for (const l of r.say) if (l.fx) this.cue(l.fx); }
    if (this.mode !== 'talk' && this.keep) {
      // remaining effects play now; the words follow
      for (const q of this.queue) if (q.l.fx) this.cue(q.l.fx);
      this.queue = this.queue.filter(q => !q.l.fx);
    } else if (this.mode !== 'talk') {
      // keep at most the latest few lines for the wrap-up
      const keep = []; let n = 0;
      for (let i = this.queue.length - 1; i >= 0; i--) { const q = this.queue[i]; if (q.l.fx || q.hold || q.l.q !== undefined || n < T.wrapLines) { keep.unshift(q); if (!q.l.fx) n++; } else this.heard.push(q.l); }
      this.queue = keep;
    }
    // Outro lines play over a free camera; questions still hold.
    this.say(this.beat.outro, this.mode === 'talk' || !this.keep);
    this.emit('wrap');
  }
  // ------------------------------------------------------------ autosave
  // What is needed to pick this beat up again later.
  snapshot() {
    if (this.done || this.failed || this.beat.ci < 0) return null;
    const m = this.m.save?.() ?? null, end = this.phase === 'end';
    if (!m && !end && this.phase === 'play' && this.mode !== 'talk') return null; // set pieces start over
    const again = this.queue.findIndex(q => q.again), cur = this.choice?.l || this.line;
    const rest = (again < 0 ? this.queue.slice() : [{ l: this.queue[again].l, hold: true }, ...this.queue.slice(again + 1)]);
    if (again < 0 && cur) rest.unshift({ l: cur, hold: this.hold });
    const left = rest.filter(q => q.l.v !== undefined).map(q => [q.l.v, q.hold ? 1 : 0]);
    const fx = [...this.fx, ...this.queue.filter(q => q.l.fx).map(q => q.l.fx)];
    return { end, order: this.order.slice(), radio: this.radio.map(r => (r.fired ? 1 : 0)), left, fx,
      heard: this.heard.filter(l => l !== cur && l.v !== undefined).map(l => l.v), score: this.score, stats: { ...this.stats }, m };
  }
  restore(s) {
    const L = this.beat.ch.lines, line = i => L[i];
    this.score = clamp(s.score | 0, 0, T.maxScore);
    for (const k in this.stats) this.stats[k] = s.stats?.[k] | 0;
    this.heard = (s.heard || []).map(line).filter(Boolean);
    this.radio.forEach((r, i) => { r.fired = !!s.radio?.[i]; });
    for (const i of s.order || []) { const t = this.tasks[i]; if (t && !t.done) { t.done = true; t.k = 1; this.order.push(i); this.m.completed?.(t); } }
    for (const fx of s.fx || []) if (typeof fx === 'string') { this.cue(fx); this.events.at(-1).again = true; }
    if (s.m) this.m.restore?.(s.m);
    this.queue = (s.left || []).filter(([i]) => line(i)).map(([i, h]) => ({ l: line(i), hold: !!h }));
    this.pump();
    if (s.end) { this.phase = 'end'; this.progress = 1; this.endT = 0; }
    else if (!this.blocked) this.begin();
    if (this.phase === 'play' && !this.next) this.wrap();
  }
  // While the last words of a scene play, the player may still wander and find what was missed.
  get roam() { return this.phase === 'end' && !!this.m.roams && !this.blocked; }
  canCarry() { return !this.choice && !this.blocked && !this.queue.some(q => q.hold || q.l.q !== undefined || q.l.fx); }
  finish() { if (this.done || this.failed) return; this.done = true; this.phase = 'done'; this.emit('done'); }
  clearInput() { this.buf = 0; if (this.m.jbuf) this.m.jbuf = 0; }
  fail(why) { if (this.done || this.failed || this.god) return; this.failed = why; this.clearInput(); this.stopLine(); this.queue = []; this.choice = null; this.emit('fail', { why }); }
  // Help from a crewmate's signal flare.
  aid() { this.boost = T.aidS; this.m.aid?.(); this.emit('aid'); }

  // ------------------------------------------------------------ loop
  step(dt, inp = NO_INPUT) {
    if (this.done || this.failed) return;
    this.t += dt;
    const sdt = this.speechDt ?? dt; // speech keeps its own clock when play is slowed
    if (this.line) {
      this.lineT += sdt;
      if (this.lineT >= this.lineDur && !(this.manual && this.hold)) { this.line = null; this.hold = false; this.pump(); this.afterSpeech(); }
    } else if (this.choice) this.lineT += sdt;
    if (this.phase === 'intro' && !this.blocked) this.begin();
    this.boost = Math.max(0, this.boost - dt);

    // buffered presses survive a short lockout
    if (inp.actP) this.buf = T.actionBufferMs / 1000; else this.buf = Math.max(0, this.buf - dt);
    const live = this.phase === 'play' && !this.blocked;
    if (live) {
      this.playT += dt; this.idleT += dt;
      if (this.keep && this.opts.pace) this.paceK = (this.paceK ?? 1) + (clamp(1 - (this.backlog - 6) / 30, T.paceMin, 1) - (this.paceK ?? 1)) * Math.min(1, dt);
      this.m.step(dt, inp);
      const req = this.required, n = req.filter(t => t.done).length;
      if (this.phase === 'play') this.progress = clamp(this.m.progress ? this.m.progress() : req.length ? (n + (this.next?.k || 0) * 0.9) / req.length : 1, 0, 1);
      for (const r of this.radio) if (!r.fired && this.progress >= r.at) { r.fired = true; this.say(r.say, false); }
      if (!this.hinted && this.idleT > T.hintAfterS) { this.hinted = true; this.emit('hint'); }
    } else if (this.roam) this.m.step(dt, inp);
    else {
      this.clearInput();
      this.m.idle?.(dt, this.blocked ? NO_INPUT : inp);
    }
    if (this.phase === 'end') {
      this.endT += sdt;
      if (!this.busy && this.endT > (this.mode === 'talk' ? 0.2 : T.wrapS)) this.finish();
      else if (this.opts.carryOn && this.keep && this.mode !== 'talk' && this.endT > T.carryAfterS && this.canCarry() && this.backlog < T.carryMaxS) {
        this.carry = [...(this.line ? [this.line] : []), ...this.queue.map(q => q.l)]; this.carryAt = this.line ? this.lineT : 0;
        if (this.line) this.heard.pop();
        this.line = null; this.queue = []; this.hold = false; this.finish();
      }
    }
  }
  takeBuf() { if (this.buf > 0) { this.buf = 0; return true; } return false; }
}
