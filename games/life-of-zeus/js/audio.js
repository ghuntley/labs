// Playback through the shared iOS-safe audio session.
import { audioSession } from '../../audio-session.js';
import { cues } from './cues.js';
import { T } from './tuning.js';

const RATE = 32000;

export class Sound {
  constructor(prefs) {
    Object.assign(this, { prefs, bank: {}, raw: {}, songs: new Map(), asked: new Set(), want: null, playing: null, last: {}, lastAt: {}, voices: {}, hushed: false });
    this.session = audioSession({ gain: 0.9, muted: !!prefs.muted, connect: (c, m) => this.connect(c, m) });
    try {
      this.worker = new Worker(new URL('./studio.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = e => this.receive(e.data);
      this.worker.onerror = () => { this.worker?.terminate(); this.worker = null; this.fallback(); };
    } catch { this.worker = null; }
    this.booted = false;
  }
  boot() { if (this.booted) return; this.booted = true; if (this.worker) this.worker.postMessage({ bank: true }); else this.fallback(); if (this.want) this.ask(this.want); }
  async fallback() {
    // No module workers: render effects in small slices and skip the score.
    const { BANK } = await import('./synth.js');
    for (const [k, v] of Object.entries(BANK)) { this.receive({ k, i: 0, pcm: [v].flat()[0]() }); await new Promise(r => setTimeout(r, 4)); }
  }
  receive(d) {
    if (d.song) {
      this.songs.set(d.song, d.ch);
      for (const k of this.songs.keys()) if (this.songs.size > 3 && k !== d.song && k !== this.want && k !== this.playing?.id) { this.songs.delete(k); this.asked.delete(k); }
      this.sync();
    } else { (this.raw[d.k] ??= [])[d.i] = d.pcm; }
  }
  buffer(chs) { const b = this.ctx.createBuffer(chs.length, chs[0].length, RATE); chs.forEach((c, i) => b.getChannelData(i).set(c)); return b; }
  connect(ctx, master) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25; comp.connect(master);
    this.sfx = ctx.createGain(); this.sfx.connect(comp);
    this.mus = ctx.createGain(); this.mus.connect(comp);
    this.duckG = ctx.createGain(); this.duckG.connect(this.mus);
    this.mix(); this.boot(); this.sync();
  }
  mix() {
    const p = this.prefs; this.session.mute(!!p.muted);
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(p.sfx * 0.75, t, 0.02);
    this.mus.gain.setTargetAtTime(p.music * 0.55 * (this.hushed ? 0.35 : 1), t, 0.15);
  }
  hush(on) { if (this.hushed !== on) { this.hushed = on; this.mix(); } }
  ask(id) { if (id && id !== 'none' && this.worker && this.booted && !this.asked.has(id)) { this.asked.add(id); this.worker.postMessage({ song: id }); } }
  music(id) { if (id === this.want) return; this.want = id; this.ask(id); this.sync(); }
  sync() {
    if (!this.ctx || this.playing?.id === this.want) return;
    const t = this.ctx.currentTime, ch = this.songs.get(this.want);
    if (this.playing && (ch || this.want === 'none' || !this.want)) {
      const o = this.playing; o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(o.g.gain.value, t); o.g.gain.linearRampToValueAtTime(0, t + 0.8); o.src.stop(t + 0.85); this.playing = null;
    }
    if (!ch) { this.ask(this.want); return; }
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = this.buffer(ch); src.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.8);
    src.connect(g); g.connect(this.duckG); src.start(); this.playing = { id: this.want, src, g };
  }
  duck(sec) { const g = this.duckG.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(10 ** (-T.duckDb / 20), t, 0.02); g.setTargetAtTime(1, t + sec, 0.3); }
  get live() { return !!this.ctx && !this.prefs.muted && this.prefs.sfx > 0 && !document.hidden; }
  play(k, vol = 1, { rate = 1, vary = 0, at = 0, pan = 0, duck = 0, gap = 0.03 } = {}) {
    if (!this.live || !this.raw[k]) return;
    const now = this.ctx.currentTime;
    if (now - (this.lastAt[k] ?? -9) < gap) return;
    const v = (this.voices[k] = (this.voices[k] || []).filter(e => e > now)); if (v.length >= 4) return;
    this.lastAt[k] = now;
    const list = this.raw[k]; let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === this.last[k]) i = (i + 1) % list.length; this.last[k] = i;
    if (!list[i]) i = 0; if (!list[i]) return;
    const b = ((this.bank[k] ??= [])[i] ??= this.buffer([list[i]]));
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = b; src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary) * (this.slow || 1); g.gain.value = vol;
    src.connect(g); let out = g;
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; out = g.connect(p); }
    out.connect(this.sfx); src.start(now + at); v.push(now + at + Math.min(1, b.duration));
    if (duck) this.duck(duck);
  }
  event(e, mine, camX = 800) {
    if (!this.live) return;
    const x = e.x ?? e.h?.x;
    for (const [k, vol, o = {}] of cues(e, mine)) this.play(k, vol, { ...o, pan: x == null ? 0 : Math.max(-0.6, Math.min(0.6, (x - camX) / 1200)) });
  }
}
