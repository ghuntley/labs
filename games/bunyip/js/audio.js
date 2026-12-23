import { storage } from '../../progress.js';

// Web Audio, all synthesised: a droning bush-night score (didgeridoo, clapsticks,
// gum-leaf whistle), stings and SFX. Unlocks on the first gesture and keeps
// trying until the context is really running.
const num = (k, d) => {
  const v = parseFloat(storage.get(k));
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d;
};

// Tiny silent WAV played through <audio> moves iOS onto the media channel,
// so the ringer switch doesn't silence Web Audio.
function silentWav() {
  const n = 2205, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
  const s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); s(8, "WAVEfmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 22050, true); v.setUint32(28, 44100, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
}

const NOTE = (semi) => 55 * 2 ** (semi / 12);
// A minor pentatonic over a slow drone: Am, Am, C, G / Dm, Dm, E, Am.
const ROOTS = [12, 12, 15, 10, 17, 17, 7, 12];
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17];

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = storage.get("bunyip.mute") === "1";
    this.vol = { music: num("bunyip.music", 0.8), sfx: num("bunyip.sfx", 0.9) };
    this.song = "menu";
    this.depth = 1;
    this.step = 0;
    this.next = 0;
    this.listeners = new Set();
    const evs = ["pointerdown", "touchstart", "touchend", "mousedown", "keydown", "click"];
    const unlock = () => {
      this.start();
      if (this.ctx?.state === "running") evs.forEach((e) => removeEventListener(e, unlock, true));
    };
    evs.forEach((e) => addEventListener(e, unlock, { capture: true, passive: true }));
    document.addEventListener("visibilitychange", () => { if (!document.hidden) this.ctx?.resume().catch(() => {}); });
  }

  get state() { return this.ctx?.state ?? "suspended"; }
  onState(fn) { this.listeners.add(fn); fn(this.state); }
  emit() { for (const fn of this.listeners) fn(this.state); }

  start() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC({ latencyHint: "interactive" });
      this.ctx.onstatechange = () => this.emit();
      this.build();
      setInterval(() => this.tick(), 25);
    }
    if (this.ctx.state !== "running") this.ctx.resume().then(() => this.emit(), () => {});
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
    if (!this.silent) {
      this.silent = new window.Audio(silentWav());
      this.silent.loop = true;
      this.silent.setAttribute("playsinline", "");
    }
    if (this.silent.paused) this.silent.play().catch(() => {});
    this.emit();
  }

  build() {
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
    const makeup = c.createGain();
    makeup.gain.value = 1.3;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    this.master.connect(comp).connect(makeup).connect(lim).connect(c.destination);
    this.music = c.createGain();
    this.music.gain.value = this.vol.music;
    this.music.connect(this.master);
    this.sfx = c.createGain();
    this.sfx.gain.value = this.vol.sfx * 1.2;
    this.sfx.connect(this.master);
    // Dark cave reverb for everything musical and most effects.
    const len = c.sampleRate * 2.6, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.2;
    }
    this.verb = c.createConvolver();
    this.verb.buffer = ir;
    const vg = c.createGain();
    vg.gain.value = 0.35;
    this.verb.connect(vg).connect(this.master);
    for (const bus of [this.music, this.sfx]) {
      const send = c.createGain();
      send.gain.value = bus === this.music ? 0.7 : 0.35;
      bus.connect(send).connect(this.verb);
    }
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    this.next = c.currentTime + 0.08;
  }

  toggleMute() {
    this.muted = !this.muted;
    storage.set("bunyip.mute", this.muted ? "1" : "0");
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.02);
    this.emit();
  }

  setVolume(bus, v) {
    this.vol[bus] = v;
    storage.set("bunyip." + bus, String(v));
    if (this.ctx) this[bus].gain.setTargetAtTime(v * (bus === "sfx" ? 1.2 : 1), this.ctx.currentTime, 0.03);
  }

  setSong(name) {
    if (this.song === name) return;
    this.song = name;
    this.step = 0;
    if (this.ctx) this.next = Math.max(this.next, this.ctx.currentTime + 0.05);
  }

  // ---------- primitives ----------
  env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  tone(type, f, t, dur, peak, { dest = this.sfx, a = 0.004, to, glide = dur } = {}) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + glide);
    this.env(g, t, a, peak, dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + a + dur + 0.05);
    return o;
  }

  noise(t, dur, peak, { type = "bandpass", f = 1000, q = 1, to, dest = this.sfx, a = 0.002 } = {}) {
    const s = this.ctx.createBufferSource(), fl = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noiseBuf;
    fl.type = type;
    fl.frequency.setValueAtTime(f, t);
    if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
    fl.Q.value = q;
    this.env(g, t, a, peak, dur);
    s.connect(fl).connect(g).connect(dest);
    s.start(t, Math.random() * 1.5);
    s.stop(t + a + dur + 0.05);
  }

  // Didgeridoo: buzzy low pulse with a formant that opens on the beat and a
  // slow wobble, the "drone" under everything.
  didge(t, f, dur, v = 1, accent = false) {
    const c = this.ctx, o = c.createOscillator(), bp = c.createBiquadFilter(), lp = c.createBiquadFilter(), g = c.createGain();
    o.type = "sawtooth";
    o.frequency.value = f;
    bp.type = "bandpass"; bp.Q.value = 5;
    bp.frequency.setValueAtTime(accent ? 900 : 380, t);
    bp.frequency.exponentialRampToValueAtTime(300, t + dur);
    lp.type = "lowpass"; lp.frequency.value = 1800;
    this.env(g, t, accent ? 0.02 : 0.06, 0.5 * v, dur);
    o.connect(bp).connect(lp).connect(g).connect(this.music);
    o.start(t); o.stop(t + dur + 0.1);
    const sub = this.tone("sine", f, t, dur, 0.35 * v, { dest: this.music, a: 0.05 });
    return sub;
  }

  // Gum-leaf whistle: breathy sine with vibrato.
  leaf(t, f, dur, v = 1) {
    const c = this.ctx, o = this.tone("sine", f, t, dur, 0.16 * v, { dest: this.music, a: 0.08 });
    const lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = 5.5; lg.gain.value = f * 0.012;
    lfo.connect(lg).connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 0.1);
    this.noise(t, dur, 0.03 * v, { f: f * 2, q: 3, dest: this.music, a: 0.08 });
  }

  sticks(t, v = 1) { this.noise(t, 0.05, 0.9 * v, { type: "highpass", f: 3500, dest: this.music }); this.tone("triangle", 1800, t, 0.03, 0.25 * v, { dest: this.music }); }
  drum(t, v = 1) { this.tone("sine", 110, t, 0.35, 0.9 * v, { dest: this.music, to: 48, glide: 0.12, a: 0.002 }); this.noise(t, 0.08, 0.3 * v, { type: "lowpass", f: 400, dest: this.music }); }

  // ---------- score ----------
  tick() {
    const c = this.ctx;
    if (!c || c.state !== "running") return;
    if (this.next < c.currentTime - 0.2) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.12) {
      const t = this.next, s = this.step % 16, bar = Math.floor(this.step / 16) % 8;
      const bpm = this.song === "game" ? 84 + Math.min(this.depth, 8) * 3 : 66;
      const spb = 60 / bpm / 4;
      if (this.song === "menu" || this.song === "game") this.musicStep(t, s, bar, spb, this.song === "game");
      this.next += spb;
      this.step++;
    }
  }

  musicStep(t, s, bar, spb, game) {
    const root = ROOTS[bar];
    // Didge rhythm: long drone, punched accents.
    if (s === 0) this.didge(t, NOTE(root - 12), spb * 7, 1);
    if (s === 7) this.didge(t, NOTE(root - 12), spb * 2, 0.8, true);
    if (s === 10) this.didge(t, NOTE(root - 12), spb * 5.5, 0.9);
    if (s === 3 || s === 6 || s === 11 || s === 14) this.didge(t, NOTE(root - 12), spb * 0.8, 0.55, true);
    if (s === 0 || (game && s === 8)) this.drum(t, s === 0 ? 1 : 0.7);
    if (s % 2 === 1 && (game || bar % 2 === 0)) this.sticks(t, s % 4 === 3 ? 0.7 : 0.4);
    if (game && s === 12 && bar % 2 === 1) this.drum(t, 0.6);
    // Gum-leaf melody: sparse, wandering the pentatonic.
    const mel = [0, -1, 4, -1, 2, -1, -1, 5, 3, -1, -1, 1, -1, 6, -1, -1];
    const m = mel[(s + bar * 3) % 16];
    if (m >= 0 && (game || s % 4 === 0)) this.leaf(t, NOTE(root + 12 + PENTA[m % 8] + (bar >= 4 ? -2 : 0)), spb * (m % 3 === 0 ? 6 : 3.5), 1);
  }

  // ---------- stings ----------
  sting(name) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime + 0.03;
    if (name === "over") {
      this.setSong("none");
      [12, 10, 7, 3, 0].forEach((n, i) => this.leaf(t + i * 0.35, NOTE(n + 12), 0.6, 1.6));
      this.didge(t + 1.6, NOTE(0), 2.2, 1.2);
    }
    if (name === "down") {
      [0, 3, 7].forEach((n, i) => this.tone("triangle", NOTE(24 + n), t + i * 0.09, 0.3, 0.25));
      this.didge(t, NOTE(0), 1.2, 1.2, true);
    }
    if (name === "level") [0, 5, 7, 12, 17].forEach((n, i) => this.leaf(t + i * 0.08, NOTE(24 + n), 0.3, 1.4));
  }

  // ---------- SFX ----------
  play(name, k = 1) {
    const c = this.ctx;
    if (!c || c.state !== "running") return;
    const t = c.currentTime + 0.005, r = (a, b) => a + Math.random() * (b - a);
    switch (name) {
      case "step": this.noise(t, 0.05, 0.18 * k, { type: "lowpass", f: r(500, 800) }); break;
      case "bump": this.tone("sine", 90, t, 0.12, 0.6, { to: 55 }); this.noise(t, 0.06, 0.3, { type: "lowpass", f: 300 }); break;
      case "hit": this.noise(t, 0.09, 0.8 * k, { f: r(900, 1400), q: 0.8, to: 300 }); this.tone("triangle", 220, t, 0.1, 0.5, { to: 90 }); break;
      case "kill": this.noise(t, 0.25, 0.7, { f: 1200, q: 0.7, to: 200 }); this.tone("sawtooth", 300, t, 0.3, 0.25, { to: 60 }); break;
      case "hurt": this.tone("sawtooth", 180, t, 0.25, 0.45, { to: 70 }); this.noise(t, 0.15, 0.5, { type: "lowpass", f: 700 }); break;
      case "pickup": [0, 7, 12].forEach((n, i) => this.tone("triangle", NOTE(36 + n), t + i * 0.05, 0.12, 0.3)); break;
      case "gold": this.tone("sine", 2400, t, 0.12, 0.25); this.tone("sine", 3200, t + 0.04, 0.18, 0.2); this.tone("sine", 2800, t + 0.09, 0.2, 0.15); break;
      case "heal": [0, 4, 7, 12].forEach((n, i) => this.tone("sine", NOTE(31 + n), t + i * 0.07, 0.35, 0.3)); break;
      case "throw": this.noise(t, 0.25, 0.35, { f: 600, q: 2, to: 2500 }); break;
      case "rang": for (let i = 0; i < 4; i++) this.tone("triangle", 700 + i * 40, t + i * 0.06, 0.05, 0.25); break;
      case "zap": this.tone("sawtooth", 1200, t, 0.35, 0.3, { to: 100 }); this.noise(t, 0.35, 0.4, { type: "highpass", f: 3000 }); break;
      case "door": this.noise(t, 0.3, 0.35, { f: 300, q: 2, to: 900, a: 0.05 }); break;
      case "drop": this.noise(t, 0.12, 0.6, { type: "lowpass", f: 900 }); this.tone("sine", 140, t + 0.05, 0.15, 0.6, { to: 60 }); break;
      case "croak": this.tone("sawtooth", 70, t, 0.5, 0.4, { to: 55, a: 0.05 }); this.tone("square", 140, t, 0.5, 0.08, { to: 110, a: 0.05 }); break;
      case "growl": this.tone("sawtooth", 120, t, 0.4, 0.35, { to: 80, a: 0.05 }); break;
      case "howl": this.tone("sine", 400, t, 0.7, 0.25, { to: 650, a: 0.15 }); this.tone("sine", 402, t + 0.5, 0.5, 0.2, { to: 380 }); break;
      case "fire": this.noise(t, 0.3, 0.5, { f: 500, q: 1, to: 1800, a: 0.03 }); break;
      case "ui": this.tone("square", 660, t, 0.05, 0.12); break;
      case "start": [0, 3, 7, 12].forEach((n, i) => this.leaf(t + i * 0.1, NOTE(24 + n), 0.4, 1.3)); this.drum(t); break;
    }
  }
}
