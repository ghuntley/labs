import { storage } from '../../progress.js';

// Web Audio, all synthesised: surf-rock score, stings and SFX. Unlocks on the
// first gesture and keeps trying until the context is really running.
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

const A = 55, NOTE = (semi) => A * 2 ** (semi / 12);
// E phrygian dominant, the surf-rock scale (semitones above A).
const SCALE = [7, 8, 11, 12, 14, 15, 17, 19, 20, 23, 24, 26];
const CHORDS = [7, 8, 7, 5]; // E, F, E, D
const MENU = [0, 5, 3, 7]; // A, D, C, E

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = storage.get("ibis.mute") === "1";
    this.vol = { music: num("ibis.music", 0.8), sfx: num("ibis.sfx", 0.9) };
    this.song = "menu";
    this.heat = 0;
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
    // Spring reverb, as is the law for surf guitar.
    const len = c.sampleRate * 2, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.5 * (1 + 0.5 * Math.sin(i / 40));
    }
    this.verb = c.createConvolver();
    this.verb.buffer = ir;
    const vg = c.createGain();
    vg.gain.value = 0.3;
    this.verb.connect(vg).connect(this.master);
    this.guitarBus = c.createGain();
    this.guitarBus.connect(this.music);
    const send = c.createGain();
    send.gain.value = 0.8;
    this.guitarBus.connect(send).connect(this.verb);
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    this.drive = new Float32Array(1024).map((_, i) => { const x = (i / 512) - 1; return Math.tanh(x * 3); });
    this.next = c.currentTime + 0.08;
  }

  toggleMute() {
    this.muted = !this.muted;
    storage.set("ibis.mute", this.muted ? "1" : "0");
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.02);
    this.emit();
  }

  setVolume(bus, v) {
    this.vol[bus] = v;
    storage.set("ibis." + bus, String(v));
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

  // Formant voice: buzzy source through two vocal bandpasses (honks, gulls).
  voice(t, f, to, dur, peak, [f1, f2], type = "sawtooth") {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
    this.env(g, t, 0.01, peak, dur);
    for (const [ff, q] of [[f1, 6], [f2, 8]]) {
      const bp = c.createBiquadFilter();
      bp.type = "bandpass"; bp.frequency.value = ff; bp.Q.value = q;
      o.connect(bp).connect(g);
    }
    g.connect(this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  // Twangy surf guitar: bright saw + square, plucked filter, spring reverb.
  twang(t, f, dur, v = 1) {
    const c = this.ctx, lp = c.createBiquadFilter(), ws = c.createWaveShaper(), g = c.createGain();
    lp.type = "lowpass"; lp.Q.value = 4;
    lp.frequency.setValueAtTime(4200, t); lp.frequency.exponentialRampToValueAtTime(900, t + dur);
    ws.curve = this.drive;
    this.env(g, t, 0.003, 0.22 * v, dur);
    ws.connect(lp).connect(g).connect(this.guitarBus);
    for (const [type, d] of [["sawtooth", -6], ["square", 6]]) {
      const o = c.createOscillator();
      o.type = type; o.frequency.value = f; o.detune.value = d;
      o.connect(ws); o.start(t); o.stop(t + dur + 0.05);
    }
  }

  kick(t, v = 1) { this.tone("sine", 150, t, 0.3, 1.0 * v, { dest: this.music, to: 45, glide: 0.1, a: 0.002 }); }
  snare(t, v = 1) { this.noise(t, 0.16, 0.7 * v, { f: 2000, q: 0.7, dest: this.music }); this.tone("triangle", 220, t, 0.08, 0.4 * v, { dest: this.music, to: 160 }); }
  hat(t, v = 1) { this.noise(t, 0.03, 0.25 * v, { type: "highpass", f: 8000, dest: this.music }); }
  tom(t, f) { this.tone("sine", f, t, 0.22, 0.7, { dest: this.music, to: f * 0.6 }); }
  bass(t, f, dur, v = 1) { this.tone("triangle", f, t, dur, 0.6 * v, { dest: this.music }); this.tone("sawtooth", f, t, dur * 0.6, 0.12 * v, { dest: this.music }); }

  // ---------- score ----------
  tick() {
    const c = this.ctx;
    if (!c || c.state !== "running") return;
    if (this.next < c.currentTime - 0.2) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.12) {
      const t = this.next, s = this.step % 16, bar = Math.floor(this.step / 16) % 4;
      const bpm = this.song === "game" ? 150 + this.heat * 6 : 112;
      const spb = 60 / bpm / 4;
      if (this.song === "menu") this.menuStep(t, s, bar, spb);
      else if (this.song === "game") this.gameStep(t, s, bar, spb);
      this.next += spb;
      this.step++;
    }
  }

  menuStep(t, s, bar, spb) {
    const root = MENU[bar];
    if (s === 0 || s === 10) this.kick(t, 0.8);
    if (s === 4 || s === 12) this.snare(t, 0.6);
    if (s % 2 === 0) this.hat(t, s % 4 === 2 ? 0.8 : 0.4);
    if (s % 4 === 0 || s === 14) this.bass(t, NOTE(root - 12 + (s === 8 ? 7 : 0)), spb * 3);
    const arp = [0, 4, 7, 12, 7, 4, 0, 7];
    if (s % 2 === 0) this.twang(t, NOTE(root + 12 + arp[s / 2] - (root === 5 ? 1 : 0)), spb * 3, 0.7);
  }

  gameStep(t, s, bar, spb) {
    const root = CHORDS[bar], H = this.heat;
    if (s % 4 === 0 || (H >= 2 && s === 14)) this.kick(t);
    if (s === 4 || s === 12) this.snare(t);
    if (bar === 3 && s >= 12) this.tom(t, 220 - (s - 12) * 30);
    this.hat(t, s % 2 ? 0.5 : 0.9);
    if (s % 2 === 0) this.bass(t, NOTE(root - 12 + (s % 8 === 6 ? 7 : 0)), spb * 1.8);
    // Tremolo-picked lead, Misirlou-style: every 16th, walking the scale.
    const idx = [0, 1, 2, 1, 3, 2, 1, 0][Math.floor(s / 2)] + (bar === 2 ? 2 : bar === 3 ? 4 : 0);
    if (H >= 1 || bar % 2 === 0) this.twang(t, NOTE(SCALE[Math.min(idx, SCALE.length - 1)] + 12), spb * 1.2, 0.9);
    if (H >= 3 && s % 4 === 0) this.twang(t, NOTE(root + 24), spb * 2, 0.5);
  }

  // ---------- stings ----------
  sting(name) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.03;
    this.setSong("none");
    if (name === "over") {
      [19, 18, 17, 16, 7].forEach((n, i) => this.twang(t + i * 0.22, NOTE(n), i === 4 ? 1.6 : 0.3, 1.4));
      this.tone("sine", 80, t + 0.88, 1, 1, { to: 30 });
    }
    if (name === "wave") {
      [7, 11, 14, 19].forEach((n, i) => this.twang(t + i * 0.1, NOTE(n + 12), 0.5, 1.4));
      this.noise(t + 0.4, 0.8, 0.3, { type: "highpass", f: 5000 });
      setTimeout(() => this.setSong("game"), 1400);
    }
  }

  // ---------- SFX ----------
  play(name, k = 1) {
    const c = this.ctx;
    if (!c || c.state !== "running") return;
    const t = c.currentTime + 0.005, r = (a, b) => a + Math.random() * (b - a);
    switch (name) {
      case "honk": this.voice(t, 300, 210, 0.28, 0.8 * k, [700, 1300]); this.voice(t + 0.3, 280, 190, 0.3, 0.7 * k, [650, 1200]); break;
      case "squawk": this.voice(t, r(500, 650), 300, 0.18, 0.6 * k, [1100, 2200], "square"); break;
      case "flap": this.noise(t, 0.12, 0.45 * k, { f: 600, q: 0.8, to: 1500, a: 0.02 }); this.tone("sine", 90, t, 0.08, 0.3 * k, { to: 60 }); break;
      case "peck": this.noise(t, 0.03, 0.5, { f: 2800, q: 3 }); this.tone("square", 900, t, 0.03, 0.15); break;
      case "crunch": for (let i = 0; i < 4; i++) this.noise(t + i * 0.05 + r(0, 0.02), 0.04, 0.6 * k, { f: r(1500, 3500), q: 1.5 }); break;
      case "gull": for (let i = 0; i < 3; i++) this.voice(t + i * 0.16, r(1100, 1400), r(700, 900), 0.14, 0.55 * k, [1800, 3200], "square"); break;
      case "horn":
        for (const f of [98, 147.5]) { const o = this.tone("sawtooth", f, t, 1.6, 0.4, { a: 0.15 }); o.detune.value = r(-6, 6); }
        this.noise(t, 1.6, 0.15, { f: 200, q: 1, a: 0.15 });
        break;
      case "whistle": {
        const o = this.tone("sine", 2900, t, 0.55, 0.5);
        const lfo = c.createOscillator(), lg = c.createGain();
        lfo.frequency.value = 28; lg.gain.value = 180;
        lfo.connect(lg).connect(o.frequency); lfo.start(t); lfo.stop(t + 0.6);
        this.tone("sine", 3100, t + 0.62, 0.3, 0.45);
        break;
      }
      case "cockatoo": this.voice(t, 900, 1400, 0.4, 0.5, [2000, 3400], "sawtooth"); this.noise(t, 0.4, 0.3, { f: 3000, q: 2 }); break;
      case "swat": this.noise(t, 0.06, 1.0, { type: "highpass", f: 1200 }); this.tone("sine", 160, t, 0.12, 0.8, { to: 70 }); this.voice(t + 0.05, 600, 900, 0.15, 0.5, [1100, 2200], "square"); break;
      case "net": this.noise(t, 0.3, 0.6, { f: 400, q: 1, to: 2000, a: 0.05 }); this.tone("sine", 120, t + 0.25, 0.2, 0.8, { to: 50 }); break;
      case "bank": [0, 4, 7, 12].forEach((n, i) => this.tone("square", NOTE(n + 48), t + i * 0.06, 0.15, 0.25)); this.noise(t + 0.24, 0.3, 0.3, { type: "highpass", f: 6000 }); break;
      case "combo": this.tone("triangle", NOTE(48 + Math.min(k, 6) * 2), t, 0.12, 0.35); break;
      case "bin": this.noise(t, 0.25, 0.9, { type: "lowpass", f: 600 }); this.tone("sine", 140, t, 0.25, 0.7, { to: 70 }); this.noise(t + 0.05, 0.15, 0.4, { f: 3000, q: 3 }); break;
      case "stun": this.tone("sine", 1200, t, 0.6, 0.25, { to: 400 }); for (let i = 0; i < 3; i++) this.tone("sine", 2400, t + i * 0.12, 0.08, 0.15); break;
      case "drop": this.tone("triangle", 600, t, 0.2, 0.4, { to: 200 }); break;
      case "start": [0, 7, 12, 19].forEach((n, i) => this.twang(t + i * 0.08, NOTE(n + 19), 0.6, 1.3)); break;
    }
  }
}
