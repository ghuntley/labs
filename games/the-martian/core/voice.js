// Which lines exist, and the queue that speaks them one at a time.
// Pure logic: playback is supplied by a backend { load(id) -> Promise|null, start(clip, at), stop(), clock() }.
import { T } from './tuning.js';

export const FINALE = 'Five hundred and forty-nine sols on Mars. Every human instinct, on every continent, bent toward bringing one person home.';

// A line is { id, parts: [[who, text], ...] }.
export const partsOf = (o) => o.parts || [[o.by || o.who || 'narr', o.text]];
const line = (id, parts, extra) => ({ id, parts, ...extra });

export const summaryLine = (c) => line(`${c.n}/s`, [['narr', c.summary]]);
export const finaleLine = () => line('finale', [['narr', FINALE]]);
export const briefLine = (b) => (b.brief ? line(`${b.id}/b`, b.briefBy || [['narr', b.brief]]) : null);
export const itemLine = (b, i) => { const it = b.items[i]; return it?.text ? line(`${b.id}/i${i}`, it.t === 'ask' ? [['narr', it.text]] : partsOf(it), { label: it.pick || it.label }) : null; };
export const endLine = (b) => (b.end ? line(`${b.id}/e`, partsOf(b.end)) : null);
export const noteLine = (b, i) => line(`${b.id}/n${i}`, partsOf(b.notes[i]));
export const cueLine = (b, i) => line(`${b.id}/c${i}`, partsOf(b.cues[i]));
export const decoyLine = (b, i) => { const d = b.decoys[i]; return line(`${b.id}/d${i}`, d.parts || [[d.by || 'narr', d.why]]); };
export function optLines(b, i, j) {
  const o = b.items[i].opts[j], out = [];
  if (o.by && o.by !== 'none') out.push(line(`${b.id}/o${i}.${j}`, o.parts || [[o.by, o.text]], { mine: true }));
  out.push(line(`${b.id}/r${i}.${j}`, o.rparts || [[o.who, o.reply]], { as: o.as }));
  return out;
}

// Body language for a spoken line: 'hot', 'up', 'low', 'muse' or undefined.
export const gestureOf = (b, id) => b.gest?.[id.slice(id.indexOf('/') + 1)];

// Every spoken line of a beat, in reading order.
export function beatLines(b) {
  const out = [briefLine(b)];
  (b.cues || []).forEach((_, i) => out.push(cueLine(b, i)));
  b.items.forEach((it, i) => { out.push(itemLine(b, i)); (it.opts || []).forEach((_, j) => out.push(...optLines(b, i, j))); });
  (b.decoys || []).forEach((_, i) => out.push(decoyLine(b, i)));
  out.push(endLine(b));
  b.notes.forEach((_, i) => out.push(noteLine(b, i)));
  return out.filter(Boolean);
}

// Index of the part being spoken t seconds in. marks are start times of parts 1..n.
export function partAt(parts, t, dur, marks) {
  if (parts.length < 2) return 0;
  if (!marks) { const total = parts.reduce((a, p) => a + p[1].length, 0); let acc = 0; marks = parts.slice(0, -1).map((p) => ((acc += p[1].length) / total) * dur); }
  let k = 0; while (k < marks.length && t >= marks[k]) k++;
  return Math.min(k, parts.length - 1);
}

// Splits a long subtitle at sentence ends so that it never fills more than a few lines.
export function chunks(text, max = T.subChars) {
  if (text.length <= max) return [text];
  const bits = [], re = /[.!?…]+["”']?\s+/g; let at = 0, m;
  while ((m = re.exec(text))) { bits.push(text.slice(at, re.lastIndex)); at = re.lastIndex; }
  if (at < text.length) bits.push(text.slice(at));
  const goal = text.length / Math.ceil(text.length / max), out = [];
  for (const b of bits) {
    const i = out.length - 1;
    if (i >= 0 && (out[i].length < goal * 0.6 || out[i].length + b.length <= goal * 1.2)) out[i] += b; else out.push(b);
  }
  if (out.length > 1 && out[out.length - 1].length < goal * 0.4) out.push(out.splice(-2).join(''));
  return out.map((c) => c.trim());
}

// Cues of a beat whose threshold has been crossed and not yet fired.
export function dueCues(b, progress, fired) {
  const out = [];
  (b.cues || []).forEach((c, i) => { if (i >= fired && progress >= c.at) out.push(i); });
  return out;
}

export class VoiceQueue {
  constructor(backend, hooks = {}) {
    this.be = backend; this.hooks = hooks; this.q = []; this.missed = []; this.cur = null; this.gap = 0; this.held = false; this.idleT = 0; this.spoken = 0;
  }
  get busy() { return !!(this.cur || this.q.length); }
  get speaking() { return !!this.cur?.on; }
  get id() { return this.cur?.line.id || ''; }
  get left() { return this.cur?.clip ? this.cur.clip.dur - this.cur.t : 0; }

  // Replaces whatever is playing.
  play(lines, delay = 0) { this.stop(); this.add(lines); this.gap = delay; }
  // Appends. With max, the oldest waiting lines are dropped so speech keeps up with play.
  add(lines, max = Infinity) {
    for (const l of [].concat(lines)) if (l && this.be.has(l.id)) this.q.push(l);
    while (this.q.length > max) this.missed.push(this.q.shift());
    this.ahead();
  }
  // Decodes only the next few lines, so that reading a whole chapter's log stays light.
  ahead() { for (const l of this.q.slice(0, T.voiceAheadClips)) this.be.load(l.id); }
  // Lines that were dropped, are still waiting or have barely begun, oldest first. Clears the record.
  unheard() {
    const c = this.cur, early = c && (!c.on || c.t < c.clip.dur * T.voiceHeardFrac) ? [c.on && c.t > 1 ? { ...c.line, from: c.t - 0.3 } : c.line] : [];
    const out = [...early, ...this.missed, ...this.q]; this.missed = [];
    return out;
  }
  // Queues behind the current line. A backlog cuts the current line short.
  follow(l) {
    if (!l) return;
    if (!this.busy) return this.play(l, 0.15);
    if (this.q.length >= T.voiceQueueMax - 1 || this.cur?.line.id.endsWith('/b')) return this.play(l, 0.1);
    this.add(l);
  }
  stop() {
    if (this.cur) { if (this.cur.on) this.be.stop(); this.hooks.end?.(this.cur.line, true); }
    this.cur = null; this.q = []; this.gap = 0;
  }
  skip() { if (this.cur) this.finish(true); }
  finish(cut) {
    const c = this.cur; this.cur = null;
    if (c.on) this.be.stop();
    if (!cut) this.spoken++;
    this.gap = this.q[0]?.gap ?? T.voiceGapS;
    this.hooks.end?.(c.line, cut);
    if (!this.busy) { this.idleT = 0; this.hooks.idle?.(c.line, cut); }
  }
  hold(on) {
    if (on === this.held) return;
    this.held = on;
    if (this.cur?.on) { if (on) { this.cur.t = this.be.clock(); this.be.stop(); } else this.be.start(this.cur.clip, this.cur.t); }
  }
  update(dt) {
    if (this.held) return;
    if (!this.cur) {
      if (!this.q.length) { this.idleT += dt; return; }
      if ((this.gap -= dt) > 0) return;
      const l = this.q.shift();
      this.cur = { line: l, t: 0, wait: 0, on: false, part: -1, clip: null };
      const c = this.cur;
      this.be.load(l.id).then((clip) => { c.clip = clip || false; }, () => { c.clip = false; });
      this.ahead();
    }
    const c = this.cur;
    if (!c.on) {
      c.wait += dt;
      if (c.clip === false || (!c.clip && c.wait > T.voiceWaitS)) { this.finish(true); return; }
      if (!c.clip) return;
      c.on = true; this.be.start(c.clip, Math.min(c.line.from || 0, c.clip.dur)); this.hooks.start?.(c.line, c.clip);
      if (this.cur !== c) return;
    }
    c.t = this.be.clock();
    const k = partAt(c.line.parts, c.t, c.clip.dur, c.clip.marks);
    if (k !== c.part) { c.part = k; this.hooks.part?.(c.line, c.line.parts[k][0], c.line.parts[k][1], k, c.clip); if (this.cur !== c) return; }
    if (c.t >= c.clip.dur) this.finish(false);
  }
}

// A chapter pack that is still arriving. Each clip is handed over as soon as its bytes are in.
export class PackStream {
  constructor(size) { this.bytes = new Uint8Array(size); this.got = 0; this.over = false; this.waiting = []; }
  push(chunk) {
    const n = Math.min(chunk.length, this.bytes.length - this.got);
    this.bytes.set(n < chunk.length ? chunk.subarray(0, n) : chunk, this.got); this.got += n; this.wake();
  }
  end() { this.over = true; this.wake(); }
  get broken() { return this.over && this.got < this.bytes.length; }
  wake() { this.waiting = this.waiting.filter((w) => !this.serve(w)); }
  serve({ off, len, ok }) {
    if (this.got >= off + len) ok(this.bytes.buffer.slice(off, off + len)); else if (this.over) ok(null); else return false;
    return true;
  }
  // -> Promise of the clip's bytes, or null when the download ended early.
  clip(off, len) { return new Promise((ok) => { const w = { off, len, ok }; if (!this.serve(w)) this.waiting.push(w); }); }
}
