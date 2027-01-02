// When each recorded line is spoken. Pure timing, driven in real seconds;
// js/voice.js plays the audio and js/hud.js shows the words.
import { T } from './tuning.js';
import { VOICES } from '../story/voices.js';

// Lines from this index on describe how the scene ends, so they wait for the win.
export const AFTER = {
  '2.1': 5, '3.0': 10, '9.2': 6, '10.3': 5, '11.1': 4, '12.2': 10, '12.4': 2, '16.0': 7, '16.2': 5, '17.0': 10, '19.2': 11, '21.0': 3, '26.1': 2,
  '37.1': 6, '38.0': 11, '39.1': 1, '41.2': 3, '43.0': 7, '44.2': 2, '49.1': 5, '51.1': 5, '53.1': 6, '54.0': 1, '58.1': 9, '59.0': 6,
  '60.3': 0, '61.1': 1, '68.0': 5, '68.1': 2, '70.1': 5, '71.0': 3, '71.1': 2,
};

const cache = new Map();
// [{ at, len, dur }] per line of each beat in a chapter, or null.
export function chapterClips(ch) {
  if (cache.has(ch)) return cache.get(ch);
  const V = VOICES[ch]; if (!V) return null;
  let at = 0;
  const beats = V.b.map(flat => { const out = []; for (let i = 0; i < flat.length; i += 2) { out.push(flat[i] ? { at, len: flat[i], dur: flat[i + 1] / 100 } : null); at += flat[i]; } return out; });
  const c = { rev: V.v, beats, size: at }; cache.set(ch, c); return c;
}
export const beatClips = (ch, b) => chapterClips(ch)?.beats[b] || null;
export const afterIndex = (ch, b, n) => Math.min(n, AFTER[`${ch}.${b}`] ?? n);
// Seconds of speech that belong inside the action of a beat.
export function speechIn(ch, b) {
  const c = beatClips(ch, b); if (!c) return 0;
  return c.slice(0, afterIndex(ch, b, c.length)).reduce((a, k) => a + (k ? k.dur + T.voiceGapS : 0), 0);
}

const gapAfter = (l, nx) => (!nx ? T.voiceGapS : nx.who && nx.who === l.who ? T.voiceGapSameS : l.title || nx.title ? T.voiceGapCardS : T.voiceGapS);

export class Narration {
  // o.after: keep talking once the action is won. o.auto: advance by itself.
  // o.heard: indices already heard on an earlier attempt.
  constructor(g, clips, o = {}) {
    this.g = g; this.talk = !!g.manualLines; this.after = o.after ?? true; this.auto = o.auto ?? true;
    this.heard = o.heard || new Set();
    g.lines.forEach((l, i) => { l.i = i; l.clip = clips[i] || null; });
    g.narr = this;
    this.cur = null; this.t = 0; this.wait = this.talk ? 0 : T.voiceLeadS; this.i = 0; this.clock = 0;
    this.coda = false; this.codaT = 0; this.hold = 0; this.over = false; this.events = []; this.stall = 0; this.tailT = null;
    this.limit = this.after ? afterIndex(g.ch, g.bi, g.lines.length) : g.lines.length;
    this.span = o.span || g.span || 0;
    // where in the scene each line would start if speech filled it evenly
    this.mark = []; let acc = 0;
    for (let i = 0; i < this.limit; i++) { this.mark.push(acc); acc += this.len(g.lines[i]) + T.voiceGapS; }
    this.total = acc;
    this.skipHeard();
  }
  len(l) { return l.clip ? l.clip.dur : Math.min(T.lineMaxS, T.lineBaseS + l.text.length * T.linePerCharS); }
  skipHeard() { while (this.i < this.g.lines.length && this.heard.has(this.i)) this.i++; }
  get speaking() { return !!this.cur && this.t < this.dur; }
  get left() { return this.cur ? Math.max(0, this.dur - this.t) : 0; }
  get pending() { return this.g.lines.length - this.i; }
  // True while lines that belong inside the action are still to come.
  get telling() { return this.i < this.limit || (this.speaking && this.cur.i < this.limit); }
  // Seconds of speech still to come.
  get ahead() { let s = this.left; for (let i = this.i; i < this.g.lines.length; i++) if (!this.heard.has(i)) s += this.len(this.g.lines[i]) + T.voiceGapS; return s; }
  // May a finished scene stay open for the rest of its lines?
  get wantsRoom() { return this.after && !this.over && this.ahead > T.roamMinS; }
  get told() { return this.over || (!this.cur && this.pending <= 0); }
  open() { this.limit = this.g.lines.length; this.span = 0; this.wait = Math.min(this.wait, 0.3); }
  skipLine() { if (this.cur && this.t > 0.15) { this.heard.add(this.cur.i); this.stop(); this.wait = 0; } }
  drop() { this.stop(); this.over = true; this.i = this.g.lines.length; }
  emit(type, d = {}) { d.type = type; this.events.push(d); }

  start(l) {
    this.cur = l; this.t = 0; this.stall = 0; this.dur = this.len(l);
    this.gap = gapAfter(l, this.g.lines[l.i + 1]);
    this.emit('speak', { line: l, dur: this.dur, coda: this.coda });
  }
  stop() { if (this.cur) { this.emit('hush', { line: this.cur }); this.cur = null; } }

  // Simulation events for this frame.
  handle(e) {
    if (!this.talk) return;
    if (e.type === 'line' && e.talk) { this.stop(); this.start(e.line); }
    else if (e.type === 'choose' || e.type === 'skipped' || e.type === 'win') this.stop();
  }
  // May a conversation move on by itself?
  get ready() { return !this.cur || this.t >= this.dur + this.gap + T.voiceTalkPadS; }

  due() {
    const g = this.g;
    if (this.i >= this.limit) return false;
    if (this.i < g.said) return true; // released by something the player did
    // speech fills most of the scene: keep it flowing
    if (!this.span || this.total > this.span * T.voiceFillFrac) return true;
    const at = this.mark[this.i] / Math.max(1, this.total);
    return g.progress >= at * T.voiceSpread || this.wait < -T.voiceMaxWaitS;
  }

  next() { const l = this.g.lines[this.i++]; this.skipHeard(); this.start(l); }
  finish() { if (this.cur) this.heard.add(this.cur.i); this.cur = null; }

  // dt in real seconds. `busy` holds the clock while audio is still sounding.
  update(dt, I, busy = false) {
    const g = this.g; this.clock += dt;
    if (this.cur) {
      if (busy && this.t + dt >= this.dur && this.stall < T.voiceStallS) this.stall += dt; else this.t += dt;
    }
    if (this.talk || this.over) return;
    if (g.state === 'lost') { this.stop(); return; }

    if (this.coda) return this.listen(dt, I);
    if (this.cur) {
      if (this.t >= this.dur + this.gap) { this.finish(); this.wait = 0; this.emit('hush', {}); }
      else return;
    }
    this.wait -= dt;
    if (g.state === 'won') return;
    if (this.wait <= 0 && this.due()) this.next();
  }

  // Called once the won scene would end. True keeps the scene open.
  linger() {
    if (this.talk || this.over) return false;
    if (this.coda) return true;
    const more = this.after && this.pending > 0;
    if (!more) {
      // let a closing line land, within reason
      if (this.tailT === null) this.tailT = this.left <= T.voiceTailS ? this.clock + T.voiceTailS : -1;
      if (this.left > 0.15 && this.clock < this.tailT) return true;
      if (!this.after || this.left <= 0.15 || this.tailT > 0) { this.over = true; return false; }
    }
    this.coda = true; this.codaT = 0; this.hold = 0;
    this.emit('coda', { line: this.cur });
    if (this.cur && !this.speaking) this.finish();
    if (!this.cur) this.next();
    return true;
  }
  listen(dt, I = {}) {
    this.codaT += dt;
    if (I.c) { this.hold += dt; if (this.hold > T.skipHoldS) return this.end(); } else this.hold = 0;
    const pressed = (I.pa || I.pb) && this.codaT > T.codaGraceS && this.t > 0.15;
    if (pressed || (this.auto && this.t >= this.dur + this.gap + T.voiceTalkPadS)) {
      if (pressed) this.emit('hush', { line: this.cur });
      this.finish();
      if (this.pending > 0) this.next(); else this.end();
    }
  }
  end() { this.stop(); this.coda = false; this.over = true; this.emit('codaEnd'); }
}
