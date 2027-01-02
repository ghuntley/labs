// Walks one chapter: scenes, choices and combat phases in order.
import { T } from './tuning.js';
import { CHAPTERS } from './story.js';
import { missionFor } from './missions.js';
import { Sim } from './sim.js';

export const FLAGS = CHAPTERS.flatMap(c => c.steps.filter(s => s.t === 'choice').flatMap(s => s.opts.map(o => o.flag)));
export const packFlags = f => FLAGS.reduce((m, k, i) => (f[k] ? m | (1 << i) : m), 0);
export const unpackFlags = m => Object.fromEntries(FLAGS.filter((k, i) => m & (1 << i)).map(k => [k, true]));
export const CAMPAIGN = CHAPTERS.filter(c => c.act < 5).length;
export const isDone = (d, i) => !!(i < 30 ? d.d0 & (1 << i) : d.d1 & (1 << (i - 30)));
export const markDone = (d, i) => (i < 30 ? { d0: d.d0 | (1 << i) } : { d1: d.d1 | (1 << (i - 30)) });
export const countDone = d => CHAPTERS.reduce((n, _, i) => n + (isDone(d, i) ? 1 : 0), 0);

export const readSec = l => T.readBaseSec + l.x.length / T.readCharsPerSec;
// How long a line holds. `voiced` is the clip length, Infinity while loading, or undefined without sound.
export const holdSec = (l, voiced) => (voiced === undefined ? readSec(l) : Math.max(T.voiceMinSec, voiced + T.voiceGapSec));

export class Campaign {
  // o: { step, line, flags, pts, difficulty, quick, voiced(line, t) }
  constructor(ci, o = {}) {
    this.ci = ci; this.ch = CHAPTERS[ci]; this.o = o; this.flags = { ...(o.flags || {}) };
    this.m = missionFor(ci, this.flags);
    this.step = Math.max(0, Math.min(o.step || 0, this.ch.steps.length - 1));
    this.events = []; this.mode = 'idle'; this.t = 0; this.li = 0; this.lines = []; this.radio = []; this.say = null; this.sayT = 0; this.gap = 0; this.wait = 0; this.deaths = 0;
    this.sim = this.makeSim(this.phaseAt(this.step));
    this.sim.stats.score = o.pts || 0;
    this.enter(this.step, o.line || 0);
  }
  phaseAt(step) { return this.ch.steps.slice(0, step).filter(s => s.t === 'fight').length; }
  makeSim(phase, world) {
    const last = this.m.phases.length - 1;
    const s = new Sim(this.m, { phase: Math.min(phase, last), world, manual: true, difficulty: this.o.difficulty, god: this.o.god });
    if (phase > last) s.over = true;
    return s;
  }
  emit(t, d = {}) { this.events.push({ t, ...d }); }
  get cur() { return this.ch.steps[this.step]; }
  get line() { return this.mode === 'talk' ? this.lines[this.li] : null; }

  enter(i, li = 0) {
    this.step = i; this.t = 0;
    const s = this.cur;
    if (!s) { this.mode = 'done'; this.emit('done'); return; }
    this.emit('step', { i });
    if (s.t === 'scene') this.talk(s.lines, s.k, li);
    else if (s.t === 'choice') { this.mode = 'choice'; this.emit('choice', { s }); }
    else this.fight();
  }
  talk(lines, k, li = 0) {
    this.mode = 'talk'; this.kind = k; this.lines = lines; this.li = Math.max(0, Math.min(li, lines.length - 1)); this.t = 0;
    this.sim.clearInput(); this.emit('line', { line: this.line, k });
  }
  next() {
    if (this.mode !== 'talk') return;
    if (this.li < this.lines.length - 1) { this.li++; this.t = 0; this.emit('line', { line: this.line, k: this.kind }); }
    else this.enter(this.step + 1);
  }
  skip() { if (this.mode === 'talk') this.enter(this.step + 1); }
  choose(i) {
    if (this.mode !== 'choice') return;
    const s = this.cur, o = s.opts[i]; if (!o) return;
    for (const q of s.opts) delete this.flags[q.flag];
    this.flags[o.flag] = true;
    const m = missionFor(this.ci, this.flags);
    m.phases.forEach((p, k) => { this.m.phases[k].foes = p.foes; });
    this.emit('chose', { o });
    if (o.lines.length) { this.talk(o.lines, 'talk'); } else this.enter(this.step + 1);
  }
  fight() {
    this.mode = 'fight'; this.say = null; this.gap = 0.6; this.wait = 0;
    const k = this.phaseAt(this.step);
    this.sim.pending = k; this.sim.nextPhase();
    this.radio = (this.sim.ph.lines || []).map(l => ({ l, at: l.at || 0 }));
    this.emit('fight', { k });
  }
  // Restart the current phase on the same ground.
  retry() {
    const old = this.sim, k = this.phaseAt(this.step);
    this.deaths++;
    const s = this.sim = this.makeSim(k, old.world);
    Object.assign(s.stats, old.stats, { deaths: old.stats.deaths });
    // ease off a little after repeated losses
    s.ease = Math.max(0.7, 1 - this.deaths * T.easePerDeath);
    this.emit('retry'); this.fight();
  }
  skipFight() { if (this.mode === 'fight' || this.mode === 'lost') { if (this.mode === 'lost') this.retry(); this.skipped = true; this.radio = []; this.say = null; this.sim.completePhase(); this.enter(this.step + 1); } }

  // A passing remark from the crew, only when the channel is free.
  bark(l) { if (this.mode !== 'fight' || this.say || this.radio.some(r => r.at <= this.sim.st.t + 2)) return false; this.speak(l, true); return true; }
  speak(l, bark) { this.say = l; this.sayT = 0; this.isBark = !!bark; this.emit('say', { line: l, bark: !!bark }); }
  held(l, t) { return this.o.quick ? 0.05 : holdSec(l, this.o.voiced?.(l, t)); }

  update(dt, auto = true) {
    this.t += dt;
    if (this.mode === 'talk') { if ((auto || this.o.quick) && this.t >= this.held(this.line, this.t)) this.next(); return; }
    if (this.mode === 'choice') { if (this.o.quick && this.t > 0.3) this.choose(0); return; }
    if (this.mode !== 'fight') return;
    const S = this.sim;
    S.update(dt);
    if (this.say) { this.sayT += dt; if (this.sayT >= this.held(this.say, this.sayT)) { this.say = null; this.gap = T.radioGapSec; this.emit('hush'); } }
    else if ((this.gap -= dt) <= 0) {
      const i = this.radio.findIndex(r => r.at <= S.st.t || S.st.done);
      if (i >= 0) this.speak(this.radio.splice(i, 1)[0].l);
    }
    if (S.state === 'lost') { this.wait += dt; if (this.wait > T.respawnSec) { this.mode = 'lost'; this.say = null; this.emit('lost', { why: S.why }); } return; }
    if (S.st.done) {
      this.wait += dt;
      const owed = this.radio.length || (this.say && !this.isBark);
      if (this.wait >= (this.o.quick ? 0.1 : T.phaseGapSec) && (!owed || this.wait > T.radioHoldSec || this.o.quick)) {
        // anything still unsaid carries into the next scene
        const rest = this.o.quick ? [] : [...(this.say && !this.isBark ? [this.say] : []), ...this.radio.map(r => r.l)];
        this.radio = []; this.say = null; this.emit('hush');
        if (rest.length) { this.talk(rest, 'talk'); } else this.enter(this.step + 1);
      }
    }
  }
  // Where to resume. Mid-fight resumes at the start of that phase; a finished fight or a made choice moves on.
  bookmark() {
    let step = this.step, line = 0;
    if (this.mode === 'talk') { if (this.cur.t === 'scene') line = this.li; else step++; }
    else if (this.mode === 'fight' && this.sim.st?.done) step++;
    return { ch: this.ci, step: Math.min(step, 63), line: Math.min(line, 63), pts: Math.round(this.sim.stats.score), flags: packFlags(this.flags) };
  }
}
