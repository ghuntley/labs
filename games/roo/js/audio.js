import { storage } from '../../progress.js';

// Web Audio, all synthesised: Oz-rock score with a didgeridoo drone, stings,
// and fight SFX. Unlocks on the first gesture and keeps trying until running.
const num = (k, d) => {
  const v = parseFloat(storage.get(k));
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d;
};

// Tiny silent WAV. Playing it through an <audio> element moves iOS onto the
// media channel, so the ringer switch doesn't silence Web Audio.
function silentWav() {
  const n = 2205, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
  const s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); s(8, "WAVEfmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 22050, true); v.setUint32(28, 44100, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
}

const E = 41.2, NOTE = (semi) => E * 2 ** (semi / 12);
// Four-bar riffs as [step, semitone above low E, length in steps].
const RIFF = [
  [[0, 12, 2], [3, 12, 1], [4, 12, 2], [6, 15, 2], [8, 17, 3], [11, 17, 1], [12, 15, 2], [14, 12, 2]],
  [[0, 12, 2], [3, 12, 1], [4, 12, 2], [6, 15, 2], [8, 10, 3], [11, 10, 1], [12, 12, 4]],
  [[0, 17, 2], [3, 17, 1], [4, 17, 2], [6, 19, 2], [8, 17, 3], [11, 15, 1], [12, 12, 4]],
  [[0, 12, 2], [2, 12, 1], [4, 15, 2], [6, 17, 2], [8, 19, 2], [10, 17, 2], [12, 22, 2], [14, 19, 2]],
];
const BASS = [12, 12, 17, 19];
const ARP = [[0, 7, 12, 16], [5, 12, 17, 21], [7, 14, 19, 23], [5, 12, 17, 21]];

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = storage.get("roo.mute") === "1";
    this.vol = { music: num("roo.music", 0.8), sfx: num("roo.sfx", 0.9) };
    this.song = "menu";
    this.intensity = 1;
    this.step = 0;
    this.next = 0;
    this.listeners = new Set();
    this.arm();
  }

  // Capture-phase listeners stay armed until the context is really running.
  arm() {
    const evs = ["pointerdown", "touchstart", "touchend", "mousedown", "keydown", "click"];
    const unlock = () => {
      this.start();
      if (this.ctx?.state === "running") evs.forEach((e) => removeEventListener(e, unlock, true));
    };
    evs.forEach((e) => addEventListener(e, unlock, { capture: true, passive: true }));
    document.addEventListener("visibilitychange", () => { if (!document.hidden) this.ctx?.resume?.().catch(() => {}); });
    addEventListener("focus", () => this.ctx?.resume?.().catch(() => {}));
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
      this.timer = setInterval(() => this.tick(), 25);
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
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    const makeup = c.createGain();
    makeup.gain.value = 1.3;
    this.master.connect(comp).connect(makeup).connect(lim).connect(c.destination);
    this.music = c.createGain();
    this.music.gain.value = this.vol.music;
    this.musicDuck = c.createGain();
    this.music.connect(this.musicDuck).connect(this.master);
    this.sfx = c.createGain();
    this.sfx.gain.value = this.vol.sfx * 1.2;
    this.sfx.connect(this.master);
    // A bit of pub-room reverb on everything.
    const len = c.sampleRate * 1.6, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    }
    this.verb = c.createConvolver();
    this.verb.buffer = ir;
    const vg = c.createGain();
    vg.gain.value = 0.22;
    this.verb.connect(vg).connect(this.master);
    for (const bus of [this.music, this.sfx]) { const s = c.createGain(); s.gain.value = 0.35; bus.connect(s).connect(this.verb); }
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    this.curves = { crunch: this.curve(12), fuzz: this.curve(80) };
    this.didge();
    this.next = c.currentTime + 0.08;
  }

  curve(k) {
    const n = 2048, a = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / n) * 2 - 1; a[i] = ((1 + k) * x) / (1 + k * Math.abs(x)); }
    return a;
  }

  // ---------- settings ----------
  toggleMute() {
    this.muted = !this.muted;
    storage.set("roo.mute", this.muted ? "1" : "0");
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.02);
    this.emit();
    return this.muted;
  }

  setVolume(bus, v) {
    this.vol[bus] = v;
    storage.set("roo." + bus, String(v));
    if (this.ctx) this[bus].gain.setTargetAtTime(v * (bus === "sfx" ? 1.2 : 1), this.ctx.currentTime, 0.03);
  }

  setSong(name) {
    if (this.song === name) return;
    this.song = name;
    this.step = 0;
    if (this.ctx) {
      this.next = Math.max(this.next, this.ctx.currentTime + 0.05);
      this.musicDuck.gain.setTargetAtTime(name === "none" ? 0 : 1, this.ctx.currentTime, 0.1);
    }
  }

  setIntensity(n) { this.intensity = Math.max(1, Math.min(4, n)); }

  // ---------- building blocks ----------
  env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  tone(type, f, t, dur, peak, { dest = this.sfx, a = 0.004, to, glide = dur, detune = 0 } = {}) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + glide);
    o.detune.value = detune;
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
    return g;
  }

  // Distortion -> cab filter chain feeding `dest`, freed after `dur`.
  amp(t, dur, peak, { curve = this.curves.fuzz, lp = 3200, dest = this.music, a = 0.004 } = {}) {
    const c = this.ctx, ws = c.createWaveShaper(), hp = c.createBiquadFilter(), lpf = c.createBiquadFilter(), g = c.createGain();
    ws.curve = curve; ws.oversample = "2x";
    hp.type = "highpass"; hp.frequency.value = 90;
    lpf.type = "lowpass"; lpf.frequency.value = lp; lpf.Q.value = 0.9;
    this.env(g, t, a, peak, dur);
    ws.connect(hp).connect(lpf).connect(g).connect(dest);
    return ws;
  }

  kick(t, v = 1, dest = this.music) {
    this.tone("sine", 160, t, 0.38, 1.1 * v, { dest, to: 42, glide: 0.11, a: 0.002 });
    this.noise(t, 0.02, 0.5 * v, { type: "highpass", f: 3000, dest });
  }
  snare(t, v = 1) {
    this.noise(t, 0.2, 0.75 * v, { f: 1900, q: 0.7, dest: this.music });
    this.tone("triangle", 210, t, 0.1, 0.5 * v, { dest: this.music, to: 150 });
  }
  hat(t, v = 1, open = false) { this.noise(t, open ? 0.22 : 0.035, 0.28 * v, { type: "highpass", f: 8000, dest: this.music }); }
  crash(t, v = 1) { this.noise(t, 1.6, 0.4 * v, { type: "highpass", f: 4500, dest: this.music }); }
  tom(t, f) { this.tone("sine", f, t, 0.25, 0.8, { dest: this.music, to: f * 0.6 }); }

  bass(t, f, dur, v = 1) {
    const ws = this.amp(t, dur, 0.38 * v, { curve: this.curves.crunch, lp: 900 });
    for (const [type, m] of [["sawtooth", 1], ["square", 0.5]]) {
      const o = this.ctx.createOscillator();
      o.type = type; o.frequency.value = f * m;
      o.connect(ws); o.start(t); o.stop(t + dur + 0.1);
    }
  }

  power(t, f, dur, v = 1, mute = false) {
    const ws = this.amp(t, dur, (mute ? 0.16 : 0.22) * v, { lp: mute ? 1400 : 3400 });
    for (const m of [1, 1.4983, 2]) for (const d of [-8, 8]) {
      const o = this.ctx.createOscillator();
      o.type = "sawtooth"; o.frequency.value = f * m; o.detune.value = d;
      o.connect(ws); o.start(t); o.stop(t + dur + 0.1);
    }
  }

  lead(t, f, dur, v = 1, dest = this.music) {
    const ws = this.amp(t, dur, 0.16 * v, { lp: 4200, dest });
    const o = this.ctx.createOscillator(), lfo = this.ctx.createOscillator(), lg = this.ctx.createGain();
    o.type = "square"; o.frequency.value = f;
    lfo.frequency.value = 6; lg.gain.value = f * 0.012;
    lfo.connect(lg).connect(o.frequency);
    o.connect(ws); o.start(t); lfo.start(t); o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
  }

  pluck(t, f, v = 1) {
    const c = this.ctx, lp = c.createBiquadFilter(), g = c.createGain();
    lp.type = "lowpass"; lp.frequency.setValueAtTime(3500, t); lp.frequency.exponentialRampToValueAtTime(500, t + 0.45);
    this.env(g, t, 0.003, 0.22 * v, 0.6);
    lp.connect(g).connect(this.music);
    for (const [type, d] of [["sawtooth", -5], ["triangle", 5]]) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = d;
      o.connect(lp); o.start(t); o.stop(t + 0.7);
    }
  }

  // Droning didgeridoo: low saw through wobbling vocal formants.
  didge() {
    const c = this.ctx, o = c.createOscillator(), pre = c.createGain();
    o.type = "sawtooth"; o.frequency.value = 65.4; pre.gain.value = 0.6;
    this.didgeGain = c.createGain();
    this.didgeGain.gain.value = 0;
    o.connect(pre);
    for (const [f, q, g] of [[190, 7, 1.2], [520, 9, 0.7], [1250, 11, 0.3]]) {
      const bp = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain(), gg = c.createGain();
      bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = q;
      lfo.frequency.value = 0.3 + Math.random() * 0.5; lg.gain.value = f * 0.4;
      lfo.connect(lg).connect(bp.frequency); lfo.start();
      gg.gain.value = g;
      pre.connect(bp).connect(gg).connect(this.didgeGain);
    }
    this.didgeGain.connect(this.music);
    o.start();
    this.didgeOsc = o;
  }

  // ---------- score ----------
  tick() {
    const c = this.ctx;
    if (!c || c.state !== "running") return;
    if (this.next < c.currentTime - 0.2) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.12) {
      const t = this.next, s = this.step % 16, bar = Math.floor(this.step / 16) % 4;
      const bpm = this.song === "menu" ? 96 : this.song === "fight" ? 136 + this.intensity * 5 : 110;
      if (this.song === "menu") this.menuStep(t, s, bar);
      else if (this.song === "fight") this.fightStep(t, s, bar);
      else if (this.song === "break") this.breakStep(t, s, bar);
      else this.didgeGain.gain.setTargetAtTime(0, t, 0.2);
      this.next += 60 / bpm / 4;
      this.step++;
    }
  }

  didgeStep(t, s, bar, level) {
    const accent = s === 0 || s === 6 || s === 10;
    this.didgeGain.gain.setTargetAtTime(level * (accent ? 1.5 : 0.9), t, 0.03);
    if (s === 0) this.didgeOsc.frequency.setTargetAtTime(NOTE(bar === 2 ? 17 : 12) * 0.79, t, 0.06);
    // Overblown "toot" on the last beat of every second bar.
    if (s === 12 && bar % 2) { this.didgeOsc.frequency.setTargetAtTime(NOTE(24) * 0.79, t, 0.02); this.didgeOsc.frequency.setTargetAtTime(NOTE(12) * 0.79, t + 0.18, 0.05); }
  }

  menuStep(t, s, bar) {
    this.didgeStep(t, s, bar, 0.45);
    if (s === 0 || s === 8 || s === 11) this.kick(t, 0.7);
    if (s === 4 || s === 12) { this.noise(t, 0.08, 0.35, { f: 2500, q: 2, dest: this.music }); }
    if (s % 2 === 0) this.noise(t, 0.05, s % 4 === 2 ? 0.14 : 0.07, { type: "highpass", f: 6000, dest: this.music });
    if (s % 2 === 0) this.pluck(t, NOTE(ARP[bar][(s / 2) % 4] + 24), s % 4 === 0 ? 1 : 0.7);
    if (s === 0 || s === 10) this.bass(t, NOTE(ARP[bar][0] + 12), 0.4, 0.6);
  }

  fightStep(t, s, bar) {
    const I = this.intensity, root = NOTE(BASS[bar]);
    this.didgeStep(t, s, bar, 0.32);
    if (s === 0 && bar === 0 && I >= 3) this.crash(t);
    if (s === 0 || s === 8 || (I >= 2 && s === 10) || (I >= 4 && s % 4 === 2)) this.kick(t);
    if (s === 4 || s === 12) this.snare(t);
    if (bar === 3 && I >= 2 && s >= 13) this.snare(t, 0.5 + (s - 12) * 0.15);
    if (I >= 4 && bar === 3 && s >= 8 && s < 13 && s % 2 === 0) this.tom(t, 180 - s * 6);
    if (I >= 3 ? true : s % 2 === 0) this.hat(t, s % 4 === 2 ? 1 : 0.6, s === 14);
    if (s % 2 === 0) this.bass(t, s % 4 === 0 ? root : root * (s === 6 || s === 14 ? 2 : 1), 0.16);
    const spb = 60 / (136 + I * 5) / 4;
    for (const [st, semi, len] of RIFF[bar]) {
      if (st !== s) continue;
      if (I >= 2) this.power(t, NOTE(semi), len * spb * 0.95, 1, len === 1);
      else if (len > 1) this.power(t, NOTE(semi), spb * 0.9, 0.7, true);
    }
    if (I >= 3 && bar === 3 && s % 2 === 0) this.lead(t, NOTE([24, 27, 29, 31, 34, 31, 29, 27][s / 2]) * 2, spb * 1.8);
  }

  breakStep(t, s, bar) {
    this.didgeStep(t, s, bar, 0.5);
    if (s % 4 === 0) this.hat(t, 0.5);
    if (s === 0) this.bass(t, NOTE(BASS[bar]), 0.6, 0.5);
  }

  // ---------- stings ----------
  sting(name) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.03;
    this.setSong("none");
    this.musicDuck.gain.cancelScheduledValues(t);
    this.musicDuck.gain.setValueAtTime(1, t);
    const out = this.sfx;
    if (name === "ko") {
      this.kick(t, 1.4, out); this.crash(t, 1.4);
      [[0, 12], [0.22, 10], [0.44, 8], [0.66, 7]].forEach(([d, n]) => this.power(t + d, NOTE(n), d === 0.66 ? 1.6 : 0.2, 1.3));
      this.kick(t + 0.66, 1.3, out);
      this.play("crowd", 2.2);
    }
    if (name === "win") {
      [[0, 12], [0.18, 17], [0.36, 19], [0.6, 24]].forEach(([d, n]) => this.power(t + d, NOTE(n), d === 0.6 ? 1.4 : 0.16, 1.3));
      [16, 19, 23, 28, 31, 35].forEach((n, i) => this.lead(t + 0.6 + i * 0.09, NOTE(n) * 2, 0.5, 1.2, out));
      this.crash(t + 0.6, 1.3); this.kick(t + 0.6, 1.2, out);
      this.play("crowd", 2);
    }
    if (name === "lose") {
      // Sad trombone.
      [[0, 58.27], [0.45, 55], [0.9, 51.91], [1.35, 49]].forEach(([d, f], i) => {
        const dur = i === 3 ? 1.4 : 0.4, lp = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
        lp.type = "lowpass"; lp.frequency.setValueAtTime(400, t + d); lp.frequency.linearRampToValueAtTime(1400, t + d + 0.1); lp.frequency.linearRampToValueAtTime(600, t + d + dur);
        this.env(g, t + d, 0.04, 0.4, dur);
        lp.connect(g).connect(out);
        const o = this.ctx.createOscillator(), lfo = this.ctx.createOscillator(), lg = this.ctx.createGain();
        o.type = "sawtooth"; o.frequency.value = f * 4;
        lfo.frequency.value = i === 3 ? 5 : 0.01; lg.gain.value = i === 3 ? f * 0.15 : 0;
        lfo.connect(lg).connect(o.frequency); o.connect(lp);
        o.start(t + d); lfo.start(t + d); o.stop(t + d + dur + 0.1); lfo.stop(t + d + dur + 0.1);
      });
      this.play("boo", 1.4);
    }
  }

  // ---------- SFX ----------
  play(name, k = 1) {
    const c = this.ctx;
    if (!c || c.state !== "running") return;
    const t = c.currentTime + 0.005, r = (a, b) => a + Math.random() * (b - a);
    switch (name) {
      case "whoosh": this.noise(t, 0.2, 0.45 * k, { f: 450, q: 1.4, to: 2600, a: 0.05 }); break;
      case "jab":
        this.tone("sine", 190, t, 0.1, 1.0 * k, { to: 70, glide: 0.07 });
        this.noise(t, 0.06, 0.8 * k, { type: "lowpass", f: 2400 });
        this.noise(t, 0.025, 0.5 * k, { f: 3200, q: 2 });
        break;
      case "hook":
        this.tone("sine", 130, t, 0.32, 1.3 * k, { to: 36, glide: 0.2 });
        this.noise(t, 0.18, 1.1 * k, { type: "lowpass", f: 1500, to: 300 });
        this.noise(t, 0.03, 0.9 * k, { type: "highpass", f: 2500 });
        this.tone("square", 70, t, 0.12, 0.3 * k, { to: 40 });
        break;
      case "shove":
        this.tone("sine", 95, t, 0.18, 0.9 * k, { to: 55 });
        this.noise(t, 0.22, 0.6 * k, { type: "lowpass", f: 500 });
        this.noise(t, 0.14, 0.25 * k, { f: 1600, q: 0.8, a: 0.03 });
        break;
      case "block":
        this.tone("sine", 110, t, 0.12, 0.9, { to: 70 });
        this.noise(t, 0.09, 0.7, { f: 900, q: 2.5 });
        break;
      case "hurt":
        this.tone("sine", 95, t, 0.35, 1.3, { to: 28 });
        this.noise(t, 0.25, 1.0, { type: "lowpass", f: 900, to: 200 });
        this.grunt(t + 0.04, 0.6, 180);
        break;
      case "grunt": this.grunt(t, k, r(120, 160)); break;
      case "hiss": {
        const g = this.noise(t, 0.7, 0.35 * k, { f: 5200, q: 1.2, a: 0.08 });
        const lfo = c.createOscillator(), lg = c.createGain();
        lfo.frequency.value = 9; lg.gain.value = 0.12 * k;
        lfo.connect(lg).connect(g.gain); lfo.start(t); lfo.stop(t + 0.8);
        break;
      }
      case "hop":
        this.tone("sine", 75, t, 0.14, 0.7 * k, { to: 38 });
        this.noise(t, 0.1, 0.45 * k, { type: "lowpass", f: 350 });
        break;
      case "boing": this.tone("triangle", 160, t, 0.5, 0.6, { to: 760, glide: 0.14 }); this.hiss(t, 0.6); break;
      case "kick":
        for (const d of [0, 0.045]) {
          this.tone("sine", 90, t + d, 0.6, 1.4, { to: 24, glide: 0.4 });
          this.noise(t + d, 0.4, 1.1, { type: "lowpass", f: 900, to: 150 });
        }
        { const ws = this.amp(t, 0.25, 0.5, { dest: this.sfx, lp: 2000 }); const o = c.createOscillator(); o.type = "square"; o.frequency.setValueAtTime(60, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.25); o.connect(ws); o.start(t); o.stop(t + 0.35); }
        break;
      case "horn":
        for (const [d, len] of [[0, 0.32], [0.42, 0.75]]) for (const f of [392, 494]) {
          const ws = this.amp(t + d, len, 0.22, { dest: this.sfx, curve: this.curves.crunch, lp: 2200, a: 0.02 });
          const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.connect(ws); o.start(t + d); o.stop(t + d + len + 0.1);
        }
        break;
      case "crowd":
        this.noise(t, 1.8 * k, 0.5 * Math.min(k, 1.6), { f: 520, q: 0.5, a: 0.25 });
        this.noise(t, 1.4 * k, 0.3 * Math.min(k, 1.6), { f: 1500, q: 0.7, a: 0.2 });
        if (k > 1) for (let i = 0; i < 3; i++) this.tone("sine", r(1800, 2200), t + r(0.1, 0.7), 0.35, 0.12, { to: r(2400, 3000), a: 0.05 });
        break;
      case "boo": {
        const g = this.noise(t, 1.6 * k, 0.55, { f: 330, q: 3, to: 260, a: 0.3 });
        const lfo = c.createOscillator(), lg = c.createGain();
        lfo.frequency.value = 4; lg.gain.value = 0.15;
        lfo.connect(lg).connect(g.gain); lfo.start(t); lfo.stop(t + 2.2 * k);
        this.noise(t, 1.4 * k, 0.25, { f: 700, q: 4, a: 0.3 });
        break;
      }
      case "galah": for (let i = 0; i < 3; i++) this.tone("square", r(1400, 2000), t + i * 0.11, 0.08, 0.12, { to: 700 }); break;
      case "magpie":
        for (let i = 0; i < 7; i++) this.tone("sine", r(900, 1700), t + i * 0.08, 0.1, 0.3, { to: r(1500, 2800) });
        for (let i = 0; i < 4; i++) this.noise(t + 0.6 + i * 0.06, 0.02, 0.4, { f: 3500, q: 4 });
        this.noise(t + 0.3, 0.5, 0.35, { f: 500, q: 1, to: 2500, a: 0.2 });
        break;
      case "dropbear":
        this.noise(t, 0.5, 1.0, { type: "lowpass", f: 1200, to: 200 });
        this.tone("square", 600, t, 0.2, 0.3, { to: 140 });
        this.grunt(t + 0.1, 1.2, 70);
        this.grunt(t + 0.45, 1, 60);
        break;
      case "nom": for (let i = 0; i < 4; i++) { this.noise(t + i * 0.16, 0.06, 0.6, { f: r(900, 1600), q: 1 }); this.tone("sine", 120, t + i * 0.16, 0.06, 0.4, { to: 80 }); } break;
      case "slurp": this.tone("sine", 300, t, 0.4, 0.4, { to: 900, glide: 0.35 }); this.noise(t, 0.35, 0.2, { f: 1200, q: 3, to: 3000 }); break;
      case "esky":
        this.noise(t, 0.12, 0.8, { f: 320, q: 4 });
        this.tone("sine", 170, t, 0.16, 0.7, { to: 120 });
        this.noise(t + 0.12, 0.02, 0.5, { type: "highpass", f: 4000 });
        break;
      case "thwack": this.noise(t, 0.06, 1.0, { type: "highpass", f: 1500 }); this.noise(t, 0.1, 0.6, { f: 2600, q: 2 }); break;
      case "smash": this.noise(t, 0.5, 0.9, { type: "highpass", f: 3000 }); for (let i = 0; i < 8; i++) this.tone("sine", r(2000, 5000), t + r(0, 0.3), 0.08, 0.15); break;
      case "ko": this.tone("sine", 70, t, 1.2, 1.4, { to: 22 }); this.noise(t, 0.8, 0.8, { type: "lowpass", f: 400 }); break;
      case "bonk": this.tone("square", 600, t, 0.2, 0.35, { to: 150 }); break;
    }
  }

  // Throaty roo grunt: buzzy source through vocal formants, pitch falling.
  grunt(t, k, f) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.25);
    this.env(g, t, 0.02, 0.5 * k, 0.25);
    for (const [ff, q] of [[600, 5], [1100, 6]]) {
      const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = ff; bp.Q.value = q;
      o.connect(bp).connect(g);
    }
    g.connect(this.sfx);
    o.start(t); o.stop(t + 0.35);
    this.noise(t, 0.2, 0.2 * k, { f: 900, q: 1 });
  }

  hiss(t, k) { this.noise(t, 0.5, 0.25 * k, { f: 5200, q: 1.2, a: 0.06 }); }
}
