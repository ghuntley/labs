// Spoken lines. Each chapter's pack is fetched when that chapter is played.
import { parsePack } from '../core/voicekey.js';
import { T } from '../core/tuning.js';

const REV = 'addf5c88'; // stamped by tests/hammers-slammers/stamp.mjs
export async function fetchPack(id) {
  const r = await fetch(new URL(`../assets/voice/${id}.bin?v=${REV}`, import.meta.url));
  if (!r.ok) throw new Error(`voice ${id}: ${r.status}`);
  return parsePack(await r.arrayBuffer());
}
export const decode = (ctx, b) => new Promise((ok, no) => { const p = ctx.decodeAudioData(b, ok, no); p?.catch?.(no); });

export class Voice {
  constructor(sound, prefs) { this.sound = sound; this.prefs = prefs; this.packs = new Map(); this.cur = null; this.played = 0; this.paused = false; this.id = null; }
  get on() { return !this.off && this.prefs.voice > 0 && !this.prefs.muted && !!this.sound.ctx; }
  load(id) {
    if (this.off || !id) return Promise.resolve(null);
    let p = this.packs.get(id);
    if (p?.failed && performance.now() - p.failed > 10000) p = null;
    if (!p) {
      p = {}; this.packs.set(id, p);
      p.job = fetchPack(id).catch(() => new Promise(r => setTimeout(r, 700)).then(() => fetchPack(id))).then(k => (p.pack = k), () => { p.failed = performance.now(); return null; });
      for (const k of this.packs.keys()) if (this.packs.size > 4 && k !== 'barks' && k !== id && k !== this.id) this.packs.delete(k);
    }
    return p.job;
  }
  enter(id) { this.id = id; this.load('barks'); return this.load(id); }
  get state() { const p = this.packs.get(this.id); return !p ? 'none' : p.pack ? 'ready' : p.failed ? 'failed' : 'loading'; }

  play(line, id = this.id, deep = true) {
    this.stop(); this.late = null;
    if (deep && line && !this.sound.ctx && !this.off) this.late = [line, id];
    if (!this.on || !line) return;
    const c = this.cur = { line, st: 'wait', pos: 0, waited: 0, after: 0, deep };
    this.load(id).then(p => { const b = p?.bytes(line.k); return b ? decode(this.sound.ctx, b) : null; }).catch(() => null).then(buf => {
      if (this.cur !== c || c.st !== 'wait') return;
      if (!buf) { c.st = 'none'; return; }
      c.buf = buf; c.st = 'ready'; if (!this.paused) this.start(c);
    });
  }
  start(c) {
    const x = this.sound.ctx, s = x.createBufferSource(), g = x.createGain();
    s.buffer = c.buf; s.connect(g); g.connect(this.sound.voice);
    g.gain.setValueAtTime(0, x.currentTime); g.gain.linearRampToValueAtTime(1, x.currentTime + 0.01);
    s.start(0, c.pos); c.src = s; c.g = g; c.t0 = x.currentTime - c.pos; c.st = 'play'; if (!c.pos) this.played++;
    s.onended = () => { if (c.src === s) { c.src = null; c.st = 'done'; c.pos = c.buf.duration; } };
  }
  cut(c) { if (!c?.src) return; const t = this.sound.ctx.currentTime, s = c.src; c.src = null; c.pos = Math.max(0, t - c.t0); c.g.gain.setTargetAtTime(0, t, 0.015); s.stop(t + 0.08); }
  stop() { this.cut(this.cur); this.cur = null; this.late = null; }
  pause(on) { this.paused = on; const c = this.cur; if (!c) return; if (on && c.st === 'play') { this.cut(c); c.st = 'ready'; } else if (!on && c.st === 'ready') this.start(c); }
  get pos() { const c = this.cur; return !c ? 0 : c.st === 'play' ? this.sound.ctx.currentTime - c.t0 : c.pos; }
  // Clip length on the caller's clock, for Campaign timing.
  held(line, t) {
    const c = this.cur; if (!c || c.line !== line || c.st === 'none' || !this.on) return undefined;
    if (c.st === 'done') return t - c.after;
    if (c.st === 'play') return t + Math.max(0.05, c.buf.duration - this.pos);
    return Infinity;
  }
  update(dt) {
    // a line shown before the first gesture is spoken once sound is allowed
    if (this.late && this.sound.ctx) { const [l, id] = this.late; this.late = null; if (id === this.id) this.play(l, id); }
    const c = this.cur;
    if (c && !this.paused) {
      if (c.st === 'done') c.after += dt;
      if (c.st === 'wait' && (c.waited += dt) > T.voiceWaitSec) c.st = 'none';
      if (c.st === 'play' && this.sound.ctx.state !== 'running' && (c.stall = (c.stall || 0) + dt) > 1.5) { this.cut(c); c.st = 'none'; }
      if (!this.on) { this.stop(); }
    }
    this.sound.duck(!!this.cur && !this.paused && (this.cur.st === 'play' || (this.cur.st === 'done' && this.cur.after < 0.4)), this.cur?.deep);
  }
}
