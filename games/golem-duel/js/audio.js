// Plays what the compiled game asks to be heard, through the shared audio session.
import { audioSession } from '../../audio-session.js';
import { T } from './tuning.js';
import { parseHeard } from './wire.js';

export class Audio {
  constructor(prefs, load) {
    this.prefs = prefs;
    this.load = load;
    this.list = new Map();
    this.buffers = new Map();
    this.loading = new Map();
    this.loops = new Map();
    this.voices = [];
    this.paused = false;
    this.session = audioSession({ gain: T.masterGain, muted: prefs.muted, connect: (ctx, master) => this.connect(ctx, master) });
  }
  connect(ctx, master) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.2;
    comp.connect(master);
    this.bus = { sfx: ctx.createGain(), music: ctx.createGain() };
    this.duck = ctx.createGain();
    this.bus.sfx.connect(comp);
    this.bus.music.connect(this.duck).connect(comp);
    this.apply();
    this.preload();
  }
  attach(sounds) {
    for (const s of sounds) if (s.file) this.list.set(s.name, s);
    this.preload();
  }
  preload() {
    if (!this.ctx || !this.list.size) return;
    const order = [...this.list.keys()].sort((a, b) => (b === 'music_calm') - (a === 'music_calm') || (b === 'begin') - (a === 'begin'));
    let i = 0;
    const next = () => (i < order.length ? this.fetch(order[i++]).then(next) : null);
    for (let k = 0; k < 4; k++) next();
  }
  fetch(name) {
    if (this.loading.has(name)) return this.loading.get(name);
    const s = this.list.get(name);
    if (!s || !this.ctx) return Promise.resolve(null);
    const p = this.load(`assets/${s.file}`).then((b) => b && this.ctx.decodeAudioData(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)))
      .then((buf) => { if (buf) this.buffers.set(name, buf); return buf; }, () => null);
    this.loading.set(name, p);
    return p;
  }
  apply() {
    this.session.mute(this.prefs.muted);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.bus.sfx.gain.setTargetAtTime(this.prefs.sfx, t, 0.02);
    this.bus.music.gain.setTargetAtTime(this.prefs.music * 1.25, t, 0.05);
    this.duck.gain.setTargetAtTime(this.paused ? T.pauseDuck : 1, t, 0.1);
  }
  pause(on) { this.paused = on; this.apply(); }
  get live() { return this.ctx && this.ctx.state === 'running' && !this.prefs.muted; }

  hear(text) {
    if (!this.ctx) return;
    const held = new Set(), once = new Set();
    for (const one of parseHeard(text)) {
      if (one.hold) { held.add(one.name); this.hold(one); }
      else if (!once.has(one.name)) { once.add(one.name); this.play(one.name, one.loud, one.pitch, one.side); }
    }
    for (const [name, l] of this.loops) if (!held.has(name)) this.release(name, l);
  }
  play(name, loud = 1, pitch = 1, side = 0) {
    if (!this.live || loud <= 0.001) return;
    const buf = this.buffers.get(name);
    if (!buf) {
      const at = performance.now();
      this.fetch(name).then((b) => { if (b && performance.now() - at < T.lateSoundMs) this.play(name, loud, pitch, side); });
      return;
    }
    const ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; src.playbackRate.value = pitch; g.gain.value = loud;
    let tail = src.connect(g);
    if (side && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = side; tail = tail.connect(p); }
    tail.connect(this.bus[this.list.get(name)?.channel === 'music' ? 'music' : 'sfx']);
    const v = { src, g, loud };
    if (this.voices.length >= T.maxVoices) {
      const old = this.voices.reduce((a, b) => (b.loud < a.loud ? b : a));
      if (old.loud > loud) return;
      old.g.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
      try { old.src.stop(ctx.currentTime + 0.05); } catch { /* ended */ }
      this.voices.splice(this.voices.indexOf(old), 1);
    }
    this.voices.push(v);
    src.onended = () => { const i = this.voices.indexOf(v); if (i >= 0) this.voices.splice(i, 1); g.disconnect(); };
    src.start();
  }
  hold(one) {
    let l = this.loops.get(one.name);
    const ctx = this.ctx;
    if (!l) {
      if (ctx.state !== 'running') return;
      const s = this.list.get(one.name), src = ctx.createBufferSource(), g = ctx.createGain();
      g.gain.value = 0;
      src.loop = true;
      if (one.name === 'wind') {
        src.buffer = this.wind ??= windBuffer(ctx);
        src.playbackRate.value = one.pitch;
        src.connect(g).connect(this.bus.sfx);
        src.start();
      } else {
        const buf = this.buffers.get(one.name);
        if (!buf) { this.fetch(one.name); return; }
        src.buffer = buf;
        const from = s.from ?? 0;
        src.loopStart = from; src.loopEnd = Math.min(buf.duration, from + (s.long ?? buf.duration));
        src.connect(g).connect(this.bus.music);
        src.start(0, from);
      }
      this.loops.set(one.name, (l = { src, g, loud: -1, out: one.out || T.loopFadeSec, k: one.name === 'wind' ? 0.5 : 1 }));
    }
    if (Math.abs(l.loud - one.loud) > 0.004) { l.loud = one.loud; l.g.gain.setTargetAtTime(one.loud * l.k, ctx.currentTime, 0.05); }
  }
  release(name, l) {
    this.loops.delete(name);
    const t = this.ctx.currentTime;
    l.g.gain.setTargetAtTime(0, t, l.out / 3);
    l.src.onended = () => l.g.disconnect();
    try { l.src.stop(t + l.out * 1.5); } catch { /* ended */ }
  }
  hush() { for (const [name, l] of this.loops) this.release(name, l); }
  /** A soft stone tick for menus. */
  tick(up = true) {
    if (!this.live) return;
    const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(up ? 520 : 390, t);
    o.frequency.exponentialRampToValueAtTime(up ? 780 : 260, t + 0.06);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g).connect(this.bus.sfx);
    o.start(t); o.stop(t + 0.14);
  }
}

function windBuffer(ctx) {
  const rate = 22050, n = rate * 6, f = rate / 2, buf = ctx.createBuffer(2, n, rate);
  for (let c = 0; c < 2; c++) {
    const d = new Float32Array(n + f);
    let a = 0, b = 0, seed = 99 + c * 7;
    for (let i = 0; i < n + f; i++) {
      seed = (seed * 16807) % 2147483647;
      const w = seed / 1073741823 - 1, ph = (i / n) * Math.PI * 2;
      const k = 0.03 + 0.02 * Math.sin(ph * 2 + c);
      a += (w - a) * k; b += (a - b) * k;
      d[i] = b * 5 * (0.6 + 0.4 * Math.sin(ph + c * 2));
    }
    for (let i = 0; i < f; i++) { const u = i / f; d[i] = d[i] * u + d[n + i] * (1 - u); }
    buf.getChannelData(c).set(d.subarray(0, n));
  }
  return buf;
}
