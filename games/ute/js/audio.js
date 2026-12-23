import { storage } from '../../progress.js';

// Web Audio, all synthesised: cassette pub rock, a radio and a ute. Unlocks on the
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

const NOTE = (semi) => 55 * 2 ** (semi / 12); // Semitones above A1.
// Stations on the dial: 4-bar progressions (semitones above A) and a tempo.
const SONGS = {
  menu: { bpm: 92, prog: [10, 3, 5, 10], feel: "cruise" }, // G C D G
  pub: { bpm: 132, prog: [0, 0, 5, 7], feel: "pub" }, // A A D E
  boogie: { bpm: 118, prog: [7, 7, 0, 7], feel: "boogie" }, // E E A E
};
const STATIONS = ["pub", "boogie"];

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = storage.get("ute.mute") === "1";
    this.vol = { music: num("ute.music", 0.7), sfx: num("ute.sfx", 0.9) };
    this.song = "menu";
    this.station = 0;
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
    comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
    const makeup = c.createGain();
    makeup.gain.value = 1.4;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    this.master.connect(comp).connect(makeup).connect(lim).connect(c.destination);

    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    this.drive = new Float32Array(1024).map((_, i) => Math.tanh(((i / 512) - 1) * 4));

    // Music runs through a worn cassette: wow and flutter, rolled-off top, hiss.
    this.music = c.createGain();
    this.music.gain.value = this.vol.music;
    this.band = c.createGain();
    const wow = c.createDelay(0.05), lfo = c.createOscillator(), depth = c.createGain(), tape = c.createBiquadFilter();
    wow.delayTime.value = 0.01;
    lfo.frequency.value = 0.7; depth.gain.value = 0.0012;
    lfo.connect(depth).connect(wow.delayTime); lfo.start();
    tape.type = "lowpass"; tape.frequency.value = 5200;
    this.band.connect(wow).connect(tape).connect(this.music);
    this.music.connect(this.master);
    this.hiss = this.loop("highpass", 6000, 0.012, this.music);

    this.sfx = c.createGain();
    this.sfx.gain.value = this.vol.sfx * 1.2;
    this.sfx.connect(this.master);

    // The ute: two detuned oscillators through a growly filter, plus tyre roar and gravel.
    this.eng = c.createGain();
    this.eng.gain.value = 0;
    this.engF = c.createBiquadFilter();
    this.engF.type = "lowpass"; this.engF.Q.value = 3; this.engF.frequency.value = 400;
    const ws = c.createWaveShaper();
    ws.curve = this.drive;
    this.engO = ["sawtooth", "square"].map((type, i) => {
      const o = c.createOscillator();
      o.type = type; o.frequency.value = 40; o.detune.value = i ? -1200 : 7;
      o.connect(ws); o.start();
      return o;
    });
    ws.connect(this.engF).connect(this.eng).connect(this.sfx);
    this.roar = this.loop("lowpass", 500, 0, this.sfx);
    this.gravel = this.loop("bandpass", 1800, 0, this.sfx);
    this.next = c.currentTime + 0.08;
  }

  loop(type, f, gain, dest) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true;
    fl.type = type; fl.frequency.value = f;
    g.gain.value = gain;
    s.connect(fl).connect(g).connect(dest);
    s.start();
    g.filter = fl;
    return g;
  }

  // Called every frame: speed 0..1, throttle 0..1, offroad 0..1.
  engine(speed, throttle, offroad) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, gears = 5;
    const gear = Math.min(gears - 1, Math.floor(speed * gears));
    const rpm = speed >= 1 ? 1 : 0.25 + 0.75 * (speed * gears - gear);
    const f = 38 + rpm * 70 + gear * 6;
    for (const o of this.engO) o.frequency.setTargetAtTime(f, t, 0.05);
    this.engF.frequency.setTargetAtTime(250 + rpm * 900 + throttle * 600, t, 0.05);
    this.eng.gain.setTargetAtTime(0.16 + throttle * 0.14 + speed * 0.06, t, 0.08);
    this.roar.gain.setTargetAtTime(speed * 0.25, t, 0.1);
    this.gravel.gain.setTargetAtTime(offroad * (0.15 + speed * 0.9), t, 0.05);
  }
  idle() { if (this.ctx) for (const g of [this.eng, this.roar, this.gravel]) g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2); }

  toggleMute() {
    this.muted = !this.muted;
    storage.set("ute.mute", this.muted ? "1" : "0");
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.02);
    this.emit();
  }

  setVolume(bus, v) {
    this.vol[bus] = v;
    storage.set("ute." + bus, String(v));
    if (this.ctx) this[bus].gain.setTargetAtTime(v * (bus === "sfx" ? 1.2 : 1), this.ctx.currentTime, 0.03);
  }

  setSong(name) {
    if (this.song === name) return;
    this.song = name;
    this.step = 0;
    if (this.ctx) this.next = Math.max(this.next, this.ctx.currentTime + 0.05);
  }

  // Twist the dial: a burst of static, a snatch of talkback, then the other station.
  changeStation() {
    this.station = (this.station + 1) % STATIONS.length;
    const name = STATIONS[this.station];
    if (!this.ctx) return name;
    const t = this.ctx.currentTime;
    this.setSong("none");
    this.noise(t, 0.9, 0.5, { f: 3000, q: 0.6, to: 700, dest: this.music });
    for (let i = 0; i < 5; i++) this.tone("sine", 300 + Math.random() * 900, t + 0.1 + i * 0.13, 0.08, 0.12, { dest: this.music, to: 200 + Math.random() * 600 });
    setTimeout(() => this.setSong(name), 900);
    return name;
  }
  get radio() { return STATIONS[this.station]; }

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

  // Overdriven guitar: root, fifth and octave through the fuzz, palm-muted or ringing.
  chord(t, f, dur, v = 1, power = true) {
    const c = this.ctx, lp = c.createBiquadFilter(), ws = c.createWaveShaper(), g = c.createGain();
    lp.type = "lowpass"; lp.Q.value = 1.5;
    lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(900, t + dur);
    ws.curve = this.drive;
    this.env(g, t, 0.004, 0.14 * v, dur);
    ws.connect(lp).connect(g).connect(this.band);
    for (const m of power ? [1, 1.5, 2] : [1]) {
      const o = c.createOscillator();
      o.type = "sawtooth"; o.frequency.value = f * m; o.detune.value = Math.random() * 10 - 5;
      o.connect(ws); o.start(t); o.stop(t + dur + 0.05);
    }
  }

  kick(t, v = 1) { this.tone("sine", 140, t, 0.3, 1.0 * v, { dest: this.band, to: 45, glide: 0.1, a: 0.002 }); }
  snare(t, v = 1) { this.noise(t, 0.18, 0.7 * v, { f: 1800, q: 0.7, dest: this.band }); this.tone("triangle", 200, t, 0.08, 0.4 * v, { dest: this.band, to: 150 }); }
  hat(t, v = 1) { this.noise(t, 0.03, 0.22 * v, { type: "highpass", f: 7500, dest: this.band }); }
  bass(t, f, dur, v = 1) { this.tone("triangle", f, t, dur, 0.6 * v, { dest: this.band }); this.tone("sawtooth", f, t, dur * 0.6, 0.1 * v, { dest: this.band }); }

  // ---------- score ----------
  tick() {
    const c = this.ctx;
    if (!c || c.state !== "running") return;
    if (this.next < c.currentTime - 0.2) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.12) {
      const song = SONGS[this.song];
      const spb = 60 / (song?.bpm ?? 120) / 4;
      if (song) this[song.feel](this.next, this.step % 16, song.prog[Math.floor(this.step / 16) % 4], spb);
      this.next += spb;
      this.step++;
    }
  }

  cruise(t, s, root, spb) {
    if (s === 0 || s === 8) this.kick(t, 0.6);
    if (s === 4 || s === 12) this.snare(t, 0.4);
    if (s % 2 === 0) this.hat(t, 0.5);
    if (s % 4 === 0) this.bass(t, NOTE(root), spb * 3.5);
    if (s === 0 || s === 6 || s === 10) this.chord(t, NOTE(root + 12), spb * 5, 0.7, false);
    if (s === 0) this.chord(t, NOTE(root + 19), spb * 14, 0.35, false);
  }

  // Straight-eight pub rock: chugging power chords, big backbeat.
  pub(t, s, root, spb) {
    if (s === 0 || s === 6 || s === 8) this.kick(t);
    if (s === 4 || s === 12) this.snare(t);
    if (s % 2 === 0) this.hat(t, s % 4 ? 0.5 : 0.9);
    if (s % 2 === 0) this.bass(t, NOTE(root), spb * 1.6);
    if (s % 2 === 0) this.chord(t, NOTE(root + 12), s === 0 || s === 14 ? spb * 3 : spb * 0.9, s === 0 ? 1.2 : 0.8);
  }

  // Shuffle boogie: the walking 5-6-b7 riff every pub band has played since 1973.
  boogie(t, s, root, spb) {
    const swing = s % 2 ? spb * 0.3 : 0;
    if (s % 8 === 0) this.kick(t);
    if (s === 4 || s === 12) this.snare(t + swing);
    this.hat(t + swing, s % 2 ? 0.4 : 0.8);
    if (s % 2 === 0) {
      const walk = [0, 0, 7, 7, 9, 9, 10, 9][s / 2];
      this.bass(t, NOTE(root), spb * 1.6);
      this.chord(t, NOTE(root + 12), spb * 1.4, 0.7, false);
      this.chord(t, NOTE(root + 12 + walk), spb * 1.4, 0.7, false);
    }
  }

  // ---------- stings ----------
  sting(name) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.03;
    if (name === "over") {
      this.setSong("none");
      [7, 6, 5, 4].forEach((n, i) => this.chord(t + i * 0.28, NOTE(n + 12), i === 3 ? 1.8 : 0.3, 1.4));
      this.tone("sine", 80, t + 0.9, 1, 1, { to: 30 });
    }
  }

  // ---------- SFX ----------
  play(name, k = 1) {
    const c = this.ctx;
    if (!c || c.state !== "running") return;
    const t = c.currentTime + 0.005, r = (a, b) => a + Math.random() * (b - a);
    switch (name) {
      case "thud":
        this.tone("sine", 110, t, 0.35, 1.2 * k, { to: 40 });
        this.noise(t, 0.25, 0.9 * k, { type: "lowpass", f: 900 });
        this.noise(t + 0.02, 0.12, 0.5 * k, { f: 3000, q: 1 });
        break;
      case "crash":
        this.tone("sine", 70, t, 0.8, 1.4, { to: 25 });
        this.noise(t, 1.2, 1.2, { type: "lowpass", f: 3000, to: 300 });
        for (let i = 0; i < 6; i++) this.noise(t + r(0.05, 0.6), 0.08, 0.5, { f: r(3000, 7000), q: 4 });
        break;
      case "bar": // Roo bar takes it: a big metal clang.
        for (const f of [420, 610, 1130]) this.tone("triangle", f, t, 0.8, 0.35, { to: f * 0.97 });
        this.play("thud", 0.8);
        break;
      case "airhorn":
        for (const f of [146.8, 185, 220]) { const o = this.tone("sawtooth", f, t, 1.8 * k, 0.32, { a: 0.08 }); o.detune.value = r(-8, 8); }
        this.noise(t, 1.8 * k, 0.2, { f: 400, q: 1, a: 0.08 });
        break;
      case "rumble": this.noise(t, 2.4, 0.9, { type: "lowpass", f: 200, to: 700, a: 1 }); this.tone("sawtooth", 42, t, 2.4, 0.3, { a: 1, to: 36 }); break;
      case "buffet": this.noise(t, 0.9, 1.0, { f: 300, q: 0.5, to: 1200, a: 0.05 }); break;
      case "horn": this.tone("square", 392, t, 0.4, 0.3); this.tone("square", 494, t, 0.4, 0.25); break;
      case "skid": this.noise(t, 0.5 * k, 0.5, { f: 2200, q: 3, to: 1500, a: 0.03 }); break;
      case "bell": this.tone("sine", 1318, t, 0.7, 0.5); this.tone("sine", 1047, t + 0.35, 1, 0.5); break;
      case "pump": for (let i = 0; i < 8; i++) this.tone("square", 1400, t + i * 0.18, 0.03, 0.08); this.noise(t, 1.4, 0.2, { f: 500, q: 1, a: 0.2 }); break;
      case "munch": for (let i = 0; i < 5; i++) this.noise(t + i * 0.09, 0.05, 0.6, { f: r(1500, 3000), q: 1.5 }); break;
      case "boost": this.noise(t, 1.2, 0.7, { f: 400, q: 1, to: 4000, a: 0.1 }); this.tone("sawtooth", 80, t, 1.2, 0.3, { to: 240 }); break;
      case "beam": this.tone("square", 1800, t, 0.03, 0.15); this.noise(t, 0.02, 0.3, { f: 4000, q: 2 }); break;
      case "miss": this.noise(t, 0.4, 0.8, { f: 800, q: 0.6, to: 200 }); this.tone("triangle", 880, t + 0.05, 0.12, 0.25); this.tone("triangle", 1320, t + 0.15, 0.2, 0.25); break;
      case "cb": this.noise(t, 0.15, 0.4, { type: "highpass", f: 2000 }); this.tone("square", 1000, t + 0.15, 0.05, 0.08); break;
      case "low": this.tone("square", 880, t, 0.1, 0.2); this.tone("square", 880, t + 0.2, 0.1, 0.2); break;
      case "emu": for (let i = 0; i < 4; i++) this.tone("sine", 90, t + i * 0.12, 0.1, 0.5, { to: 60 }); break;
      case "start": // Turn the key: starter whirr, then she catches.
        for (let i = 0; i < 4; i++) this.noise(t + i * 0.11, 0.08, 0.5, { type: "lowpass", f: 700 });
        this.tone("sawtooth", 50, t + 0.45, 0.5, 0.5, { to: 90 });
        break;
    }
  }
}
