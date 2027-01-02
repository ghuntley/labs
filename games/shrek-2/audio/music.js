// Layered score. A cue is up to three loops of equal length: bed, body and drive.
// With two layers the first holds bed and body together; with one, intensity only shades the level.
import { MIX } from './tuning.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ramp = (v, [a, b]) => clamp((v - a) / (b - a));

/** Gains of a cue's layers at an intensity. */
export function layerGains(level, n = 3) {
  const l = clamp(level);
  if (n === 1) return [MIX.bedFloorGain + (1 - MIX.bedFloorGain) * clamp(l / 0.5)];
  if (n === 2) return [MIX.bedFloorGain + (1 - MIX.bedFloorGain) * clamp(l / 0.5), ramp(l, MIX.driveIn)];
  return [MIX.bedFloorGain + (1 - MIX.bedFloorGain) * clamp(l / 0.4), ramp(l, MIX.bodyIn), ramp(l, MIX.driveIn)];
}

/** Playback rate that brings a cue to `bpm`, folding by octaves of tempo. 1 when too far. */
export function syncRate(own, bpm) {
  if (!own || !bpm) return 1;
  let r = bpm / own; while (r > 1.42) r /= 2; while (r < 0.71) r *= 2;
  return Math.abs(r - 1) <= MIX.syncMaxStretch ? r : 1;
}

export class Music {
  constructor(ctx, out, bank, cues, rate = 48000) {
    this.ctx = ctx; this.out = out; this.bank = bank; this.cues = cues; this.rate = rate;
    this.cur = null; this.want = null; this.cache = new Map(); this.level = 0.5;
  }
  load(id) {
    let c = this.cache.get(id);
    if (c) { this.cache.delete(id); this.cache.set(id, c); return c; }
    const q = this.cues[id];
    c = Promise.all(q.layers.map(f => this.bank.decode('music/' + f, this.rate)));
    c.catch(() => this.cache.delete(id));
    this.cache.set(id, c);
    for (const k of this.cache.keys()) { if (this.cache.size <= MIX.musicKeep) break; if (k !== id && k !== this.cur?.id) this.cache.delete(k); }
    return c;
  }

  play(id, o = {}) {
    const level = o.level ?? 0.5, fade = o.fade ?? MIX.musicFadeSec;
    this.level = level;
    if (!id || id === 'none' || !this.cues[id]) { this.want = null; this.stop(fade); return; }
    const same = (this.want?.id || this.cur?.id) === id;
    if (same && !o.restart && !o.sync) {
      if (this.want) Object.assign(this.want.o, o); else { this.intensity(level); if (o.vol !== undefined) this.cur.out.gain.setTargetAtTime(o.vol * (this.cur.q.gain ?? 1), this.ctx.currentTime, 0.2); }
      return;
    }
    const w = (this.want = { id, o: { ...o }, at: this.ctx.currentTime });
    if (this.cur && (o.fade !== undefined && o.fade < 0.5 || o.sync)) this.stop(Math.min(fade, o.sync ? 0.1 : fade));
    return this.load(id).then(bufs => {
      if (this.want !== w) return;
      this.want = null; this.start(id, bufs, w.o, this.ctx.currentTime - w.at);
    }, () => { if (this.want === w) { this.want = null; this.stop(fade); } });
  }

  start(id, bufs, o, late = 0) {
    const ctx = this.ctx, q = this.cues[id], t = ctx.currentTime + 0.02, sync = !!o.sync;
    const fade = sync ? 0.01 : Math.max(MIX.musicCutSec, o.fade ?? MIX.musicFadeSec);
    this.stop(fade);
    const out = ctx.createGain(), vol = (o.vol ?? 1) * (q.gain ?? 1); out.connect(this.out);
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(vol, t + fade);
    const rate = syncRate(q.bpm, o.bpm), len = bufs[0].duration;
    let off = o.at || 0; if (sync) off = (off + (late + 0.02) * rate) % len;
    const G = layerGains(this.level, bufs.length);
    const layers = bufs.map((b, i) => {
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = !q.once; s.playbackRate.value = rate;
      g.gain.value = G[i]; s.connect(g); g.connect(out); s.start(t, off); return { s, g, v: G[i] };
    });
    this.cur = { id, q, out, layers, t0: t, off, rate, len, vol, sync };
  }
  /** Seconds into the cue. */
  pos(c = this.cur, t = this.ctx.currentTime) { return c ? (((c.off + Math.max(0, t - c.t0) * c.rate) % c.len) + c.len) % c.len : 0; }
  bar(c = this.cur) { return (60 / c.q.bpm) * (c.q.beats || 4); }

  intensity(v, now = false) {
    this.level = clamp(v); const c = this.cur; if (!c) return;
    const t = this.ctx.currentTime, bar = this.bar(c), p = this.pos(c);
    let wait = (bar - (p % bar)) / c.rate; if (wait > 2.5) wait = ((bar / 2) - (p % (bar / 2))) / c.rate;
    // A change already waiting for its bar keeps that bar, so a steady climb still arrives.
    const at = now ? t : c.due > t ? c.due : t + Math.max(0, Math.min(wait, 2.5) - MIX.layerLeadSec);
    layerGains(this.level, c.layers.length).forEach((v2, i) => {
      const L = c.layers[i]; if (Math.abs(L.v - v2) < (v2 === 0 || v2 === 1 ? 0.001 : MIX.layerStep)) return; L.v = v2; c.due = at;
      const g = L.g.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setValueAtTime(g.value, at); g.linearRampToValueAtTime(v2, at + MIX.layerFadeSec);
    });
  }

  /** Keeps the beat under a rhythm game: `beat` seconds per beat, `clock` seconds since its downbeat. */
  follow(beat, clock) {
    const c = this.cur; if (!c || !beat) return;
    const r = syncRate(c.q.bpm, 60 / beat);
    if (r === 1 && Math.abs(60 / beat - c.q.bpm) > 1) return;
    const t = this.ctx.currentTime, p = this.pos(c);
    // phase error in real seconds, within one beat of the game
    const per = beat, mine = p / r; let err = ((clock - mine) % per + per) % per; if (err > per / 2) err -= per;
    if (Math.abs(c.rate - r) < 1e-3 && Math.abs(err) < MIX.syncDriftSec) return;
    const off = (((p + err * r) % c.len) + c.len) % c.len, at = t + 0.03;
    c.layers = c.layers.map(L => {
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = L.s.buffer; s.loop = true; s.playbackRate.value = r;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(L.v, at + 0.08); s.connect(g); g.connect(c.out); s.start(at, (off + 0.03 * r) % c.len);
      L.g.gain.cancelScheduledValues(t); L.g.gain.setTargetAtTime(0, at, 0.03); L.s.stop(at + 0.2);
      return { s, g, v: L.v };
    });
    Object.assign(c, { t0: at, off: (off + 0.03 * r) % c.len, rate: r, due: 0 });
  }

  stop(fade = 0.5) {
    const c = this.cur; if (!c) return; this.cur = null;
    const t = this.ctx.currentTime, f = Math.max(0.02, fade);
    c.out.gain.cancelScheduledValues(t); c.out.gain.setValueAtTime(c.out.gain.value, t); c.out.gain.linearRampToValueAtTime(0, t + f);
    for (const L of c.layers) L.s.stop(t + f + 0.05);
    c.layers[0].s.onended = () => c.out.disconnect();
  }
  clear(fade = 0.3) { this.want = null; this.stop(fade); }
}
