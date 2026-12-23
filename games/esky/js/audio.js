import { storage } from '../../progress.js';

// Web Audio, all synthesised: a chiptune score on pulse, triangle and noise
// channels, plus SFX. Unlocks on the first gesture and keeps trying until the
// context is really running.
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

const NOTE = (semi) => 220 * 2 ** (semi / 12); // Semitones above A3.
const _ = null;

// Songs: tempo, chord roots per bar (semitones from A), and a two-bar lead motif
// of 32 sixteenths (semitones above the chord root, null = rest).
const SONGS = {
  menu: {
    bpm: 104, chords: [3, 0, -4, -2], minor: [0, 1, 0, 0],
    lead: [12, _, _, 7, _, _, 4, _, 7, _, 9, _, 7, _, _, _, 12, _, _, 14, _, _, 12, _, 9, _, 7, _, 4, _, _, _],
  },
  build: {
    bpm: 112, chords: [-4, -2, -5, 0], minor: [0, 0, 1, 1],
    lead: [7, _, 9, _, 12, _, _, _, 9, _, 7, _, 4, _, _, _, 7, _, 9, _, 12, _, 14, _, 12, _, _, 9, _, _, _, _],
  },
  wave: {
    bpm: 138, chords: [0, -4, 3, -2], minor: [1, 0, 0, 0],
    lead: [12, _, 12, 15, _, 12, _, 10, 12, _, 7, _, 10, _, 12, _, 15, _, 15, 17, _, 15, _, 12, 10, _, 12, _, 7, _, 3, _],
  },
  boss: {
    bpm: 150, chords: [0, 1, 0, -1], minor: [1, 1, 1, 1],
    lead: [12, 13, 12, _, 7, _, 12, _, 13, _, 15, _, 13, 12, _, _, 12, 13, 12, _, 6, _, 7, _, 3, _, 1, _, 0, _, _, _],
  },
};

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = storage.get("esky.mute") === "1";
    this.vol = { music: num("esky.music", 0.7), sfx: num("esky.sfx", 0.85) };
    this.song = "menu";
    this.heat = 0;
    this.step = 0;
    this.next = 0;
    this.last = {};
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
    comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    const makeup = c.createGain();
    makeup.gain.value = 1.3;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    this.master.connect(comp).connect(makeup).connect(lim).connect(c.destination);
    this.music = c.createGain();
    this.music.gain.value = this.vol.music * 0.8;
    this.music.connect(this.master);
    this.sfx = c.createGain();
    this.sfx.gain.value = this.vol.sfx;
    this.sfx.connect(this.master);
    // A short slapback echo on the lead, like an old handheld through a tin can.
    this.echo = c.createDelay(1);
    this.echo.delayTime.value = 0.18;
    const fb = c.createGain(), wet = c.createGain(), lp = c.createBiquadFilter();
    fb.gain.value = 0.3; wet.gain.value = 0.35; lp.type = "lowpass"; lp.frequency.value = 2400;
    this.echo.connect(lp).connect(fb).connect(this.echo);
    lp.connect(wet).connect(this.music);
    // Pulse waves: 12.5% and 25% duty, the proper chip sound.
    const pulse = (duty) => {
      const n = 48, re = new Float32Array(n), im = new Float32Array(n);
      for (let i = 1; i < n; i++) re[i] = (2 / (i * Math.PI)) * Math.sin(i * Math.PI * duty);
      return c.createPeriodicWave(re, im);
    };
    this.p12 = pulse(0.125);
    this.p25 = pulse(0.25);
    const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), nd = nb.getChannelData(0);
    // Stepped noise sounds more NES than white noise.
    for (let i = 0, v = 0; i < nd.length; i++) { if (i % 3 === 0) v = Math.random() * 2 - 1; nd[i] = v; }
    this.noiseBuf = nb;
    this.next = c.currentTime + 0.08;
  }

  toggleMute() {
    this.muted = !this.muted;
    storage.set("esky.mute", this.muted ? "1" : "0");
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.02);
    this.emit();
  }

  setVolume(bus, v) {
    this.vol[bus] = v;
    storage.set("esky." + bus, String(v));
    if (this.ctx) this[bus].gain.setTargetAtTime(v * (bus === "music" ? 0.8 : 1), this.ctx.currentTime, 0.03);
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

  tone(type, f, t, dur, peak, { dest = this.sfx, a = 0.003, to, glide = dur } = {}) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    if (type === "p12" || type === "p25") o.setPeriodicWave(this[type]);
    else o.type = type;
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
    s.start(t, Math.random() * 0.5);
    s.stop(t + a + dur + 0.05);
  }

  kick(t, v = 1) { this.tone("sine", 160, t, 0.18, 0.9 * v, { dest: this.music, to: 40, glide: 0.08 }); }
  snare(t, v = 1) { this.noise(t, 0.12, 0.5 * v, { type: "highpass", f: 1500, dest: this.music }); this.tone("triangle", 240, t, 0.06, 0.35 * v, { dest: this.music, to: 120 }); }
  hat(t, v = 1) { this.noise(t, 0.025, 0.18 * v, { type: "highpass", f: 7000, dest: this.music }); }
  bass(t, f, dur, v = 1) { this.tone("triangle", f, t, dur, 0.55 * v, { dest: this.music, a: 0.002 }); }
  lead(t, f, dur, v = 1, type = "p25") {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.setPeriodicWave(this[type]);
    o.frequency.value = f;
    this.env(g, t, 0.005, 0.13 * v, dur);
    o.connect(g);
    g.connect(this.music);
    g.connect(this.echo);
    // Delayed vibrato on held notes.
    if (dur > 0.2) {
      const lfo = c.createOscillator(), lg = c.createGain();
      lfo.frequency.value = 6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + dur);
      lfo.connect(lg).connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 0.06);
    }
    o.start(t);
    o.stop(t + dur + 0.06);
  }

  // ---------- score ----------
  tick() {
    const c = this.ctx;
    if (!c || c.state !== "running") return;
    if (this.next < c.currentTime - 0.2) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.12) {
      const song = SONGS[this.song];
      const bpm = song ? song.bpm + (this.song === "wave" ? Math.min(this.heat, 8) * 2 : 0) : 120;
      const spb = 60 / bpm / 4;
      if (song) this.songStep(song, this.next, spb);
      this.next += spb;
      this.step++;
    }
  }

  songStep(song, t, spb) {
    const s = this.step % 16, bar = Math.floor(this.step / 16) % 4;
    const root = song.chords[bar], third = song.minor[bar] ? 3 : 4;
    const name = this.song, busy = name === "wave" || name === "boss";
    // Drums.
    if (busy) {
      if (s % 4 === 0 || (name === "boss" && s % 4 === 2 && s > 8)) this.kick(t);
      if (s === 4 || s === 12) this.snare(t);
      if (bar === 3 && s >= 12) this.snare(t, 0.5 + (s - 12) * 0.15);
      this.hat(t, s % 2 ? 0.5 : 1);
    } else {
      if (s === 0 || s === 10) this.kick(t, 0.6);
      if (s === 4 || s === 12) this.snare(t, 0.4);
      if (s % 2 === 0) this.hat(t, 0.6);
    }
    // Triangle bass.
    const b = NOTE(root - 24);
    if (busy) { if (s % 2 === 0) this.bass(t, s % 4 === 2 ? b * 2 : b, spb * 1.6); }
    else if (s % 4 === 0 || s === 14) this.bass(t, s === 8 ? b * 1.5 : b, spb * 3);
    // 12.5% arpeggio, the classic fake chord.
    const arp = [0, third, 7, 12];
    if (busy || s % 2 === 0) this.lead(t, NOTE(root + arp[(this.step >> (busy ? 0 : 1)) % 4]), spb * 0.8, busy ? 0.45 : 0.5, "p12");
    // Lead motif, leaving every fourth bar-pair for the arp to breathe.
    const pair = Math.floor(this.step / 32) % 4;
    if (name === "menu" || name === "build" ? pair !== 3 : true) {
      const n = song.lead[this.step % 32];
      if (n !== null) {
        let len = 1;
        while (len < 6 && song.lead[(this.step + len) % 32] === null) len++;
        this.lead(t, NOTE(n + (song.chords[0] ?? 0)), spb * len * 0.9, busy ? 1.0 : 0.85);
      }
    }
  }

  // ---------- stings ----------
  sting(name, then) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.03;
    this.setSong("none");
    const run = (notes, gap, type = "p25", v = 1.6) => notes.forEach((n, i) => this.tone(type, NOTE(n), t + i * gap, gap * 1.4, 0.18 * v, { dest: this.music }));
    let len = 1.2;
    if (name === "send") { run([0, 4, 7, 12, 16, 19, 24], 0.06); this.noise(t, 0.4, 0.25, { f: 3000, to: 8000 }); len = 0.7; }
    if (name === "boss") {
      for (let i = 0; i < 3; i++) this.tone("p25", NOTE(-12 + i), t + i * 0.35, 0.3, 0.25, { dest: this.music });
      this.tone("sawtooth", 55, t + 1.05, 1.2, 0.4, { to: 30 }); len = 2.2;
    }
    if (name === "clear") { run([7, 12, 16, 19, 24], 0.09, "p12"); this.tone("triangle", NOTE(-12), t + 0.45, 0.6, 0.5, { dest: this.music }); len = 1.4; }
    if (name === "over") {
      run([12, 11, 10, 9], 0.3, "p25", 1.4);
      this.tone("triangle", NOTE(-15), t + 1.2, 1.5, 0.6, { dest: this.music, to: NOTE(-27) }); len = 99;
    }
    if (then) setTimeout(() => { if (this.song === "none") this.setSong(then); }, len * 1000);
  }

  // ---------- SFX ----------
  play(name, k = 1) {
    const c = this.ctx;
    if (!c || c.state !== "running") return;
    // Rate-limit spammy sounds so a swarm doesn't turn into a wall of noise.
    const gap = { slap: 0.05, splat: 0.04, thong: 0.06, spray: 0.12, coin: 0.05, croak: 0.1, squawk: 0.12 }[name] ?? 0;
    if (gap && c.currentTime - (this.last[name] ?? 0) < gap) return;
    this.last[name] = c.currentTime;
    const t = c.currentTime + 0.005, r = (a, b) => a + Math.random() * (b - a);
    switch (name) {
      case "click": this.tone("p25", 1200, t, 0.03, 0.15); break;
      case "build": this.noise(t, 0.12, 0.5, { type: "lowpass", f: 700 }); [0, 7, 12].forEach((n, i) => this.tone("p25", NOTE(n + 12), t + i * 0.05, 0.08, 0.2)); break;
      case "upgrade": [0, 4, 7, 12, 16].forEach((n, i) => this.tone("p12", NOTE(n + 19), t + i * 0.045, 0.1, 0.2)); break;
      case "sell": [12, 7, 0].forEach((n, i) => this.tone("p25", NOTE(n + 12), t + i * 0.06, 0.08, 0.18)); this.play("coin"); break;
      case "deny": this.tone("p25", 160, t, 0.1, 0.25); this.tone("p25", 120, t + 0.11, 0.16, 0.25); break;
      case "thong": this.noise(t, 0.08, 0.25 * k, { f: 1800, q: 2, to: 600 }); break;
      case "slap": this.noise(t, 0.05, 0.5 * k, { type: "highpass", f: 1200 }); this.tone("square", r(300, 380), t, 0.04, 0.12 * k, { to: 140 }); break;
      case "zap": {
        const o = this.tone("sawtooth", 90, t, 0.25, 0.35, { to: 70 });
        const lfo = c.createOscillator(), lg = c.createGain();
        lfo.type = "square"; lfo.frequency.value = 50; lg.gain.value = 400;
        lfo.connect(lg).connect(o.frequency); lfo.start(t); lfo.stop(t + 0.3);
        this.noise(t, 0.12, 0.45, { type: "highpass", f: 4000 });
        break;
      }
      case "spray": this.noise(t, 0.35, 0.18, { type: "highpass", f: 3500, a: 0.04 }); break;
      case "lob": this.tone("p25", 300, t, 0.25, 0.15, { to: 700 }); this.noise(t, 0.3, 0.12, { f: 5000, q: 0.5 }); break;
      case "boom": this.noise(t, 0.45, 0.9 * k, { type: "lowpass", f: 1500, to: 150 }); this.tone("sine", 110, t, 0.3, 0.8 * k, { to: 35 }); this.noise(t + 0.05, 0.6, 0.15, { type: "highpass", f: 5000 }); break;
      case "splat": this.noise(t, 0.06, 0.4 * k, { f: r(600, 1200), q: 1.5, to: 200 }); this.tone("p12", r(900, 1300), t, 0.05, 0.08, { to: 300 }); break;
      case "croak": this.tone("p25", 140, t, 0.08, 0.35, { to: 90 }); this.tone("p25", 130, t + 0.1, 0.14, 0.35, { to: 70 }); break;
      case "squawk": this.tone("p12", r(1300, 1600), t, 0.12, 0.25, { to: 700 }); this.noise(t, 0.1, 0.2, { f: 2500, q: 3 }); break;
      case "roar": this.tone("sawtooth", 120, t, 0.8, 0.5, { to: 45 }); this.noise(t, 0.8, 0.5, { type: "lowpass", f: 900, to: 200 }); break;
      case "coin": this.tone("p25", NOTE(39), t, 0.04, 0.12); this.tone("p25", NOTE(44), t + 0.045, 0.1, 0.12); break;
      case "leak": this.noise(t, 0.3, 0.6, { type: "highpass", f: 2500, to: 6000, a: 0.005 }); this.tone("p25", 400, t + 0.05, 0.3, 0.25, { to: 100 }); break;
    }
  }
}
