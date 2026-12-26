import { storage } from '../../progress.js';
import { tuning } from './tuning.js';

// Web Audio, all synthesised: a pub band, a crowd and flying thongs. Unlocks on the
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
const LOOKAHEAD = 0.2;

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = storage.get("thongs.mute") === "1";
    this.vol = { music: num("thongs.music", 0.85), sfx: num("thongs.sfx", 0.8) };
    this.song = null;
    this.held = false; // Paused on purpose: don't let visibility resume the clock.
    this.listeners = new Set();
    const evs = ["pointerdown", "touchstart", "touchend", "mousedown", "keydown", "click"];
    const unlock = () => {
      this.start();
      if (this.ctx?.state === "running") evs.forEach((e) => removeEventListener(e, unlock, true));
    };
    evs.forEach((e) => addEventListener(e, unlock, { capture: true, passive: true }));
    document.addEventListener("visibilitychange", () => { if (!document.hidden && !this.held) this.ctx?.resume().catch(() => {}); });
  }

  get state() { return this.ctx?.state ?? "suspended"; }
  get now() { return this.ctx?.currentTime ?? 0; }
  // What the ear hears lags the clock by the output latency.
  get latency() { return this.ctx ? (this.ctx.outputLatency || this.ctx.baseLatency || 0) : 0; }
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
    if (this.ctx.state !== "running" && !this.held) this.ctx.resume().then(() => this.emit(), () => {});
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

    this.music = c.createGain();
    this.music.gain.value = this.vol.music;
    this.music.connect(this.master);
    // Your guitar has its own fader: it drops out when you miss.
    this.lead = c.createGain();
    this.lead.connect(this.music);
    // Small-room slapback for the pub.
    const slap = c.createDelay(0.5), fb = c.createGain(), wet = c.createGain();
    slap.delayTime.value = 0.11; fb.gain.value = 0.25; wet.gain.value = 0.25;
    this.lead.connect(slap).connect(fb).connect(slap);
    slap.connect(wet).connect(this.music);
    this.sfx = c.createGain();
    this.sfx.gain.value = this.vol.sfx * 1.2;
    this.sfx.connect(this.master);
  }

  toggleMute() {
    this.muted = !this.muted;
    storage.set("thongs.mute", this.muted ? "1" : "0");
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.02);
    this.emit();
  }

  setVolume(bus, v) {
    this.vol[bus] = v;
    storage.set("thongs." + bus, String(v));
    if (this.ctx) this[bus].gain.setTargetAtTime(v * (bus === "sfx" ? 1.2 : 1), this.ctx.currentTime, 0.03);
  }

  // Freeze the whole clock (and the song with it) for pause.
  async hold(on) {
    this.held = on;
    if (!this.ctx) return;
    if (on) await this.ctx.suspend();
    else await this.ctx.resume();
  }

  // Play a built song starting at context time `t0`. `loop` repeats it (menu jam).
  play(song, events, t0, loop = 0) {
    this.song = { events, t0, spb: 60 / song.bpm, i: 0, loop };
    if (this.ctx) this.lead.gain.setValueAtTime(1, this.ctx.currentTime);
  }
  stop() { this.song = null; }
  guitar(on) { if (this.ctx) this.lead.gain.setTargetAtTime(on ? 1 : 0.12, this.ctx.currentTime, on ? 0.01 : 0.03); }

  tick() {
    const c = this.ctx, s = this.song;
    if (!c || c.state !== "running" || !s) return;
    while (true) {
      if (s.i >= s.events.length) {
        if (!s.loop) return;
        s.t0 += s.loop * s.spb;
        s.i = 0;
      }
      const e = s.events[s.i], t = s.t0 + e.b * s.spb;
      if (t > c.currentTime + LOOKAHEAD) return;
      s.i++;
      if (t < c.currentTime - 0.05) continue;
      this.voice(e, t, e.d * s.spb);
    }
  }

  voice(e, t, dur) {
    switch (e.k) {
      case "kick": this.tone("sine", 150, t, 0.3, 1.0, { dest: this.music, to: 45, glide: 0.1, a: 0.002 }); break;
      case "snare": this.noise(t, 0.18, 0.75, { f: 1800, q: 0.7, dest: this.music }); this.tone("triangle", 200, t, 0.08, 0.4, { dest: this.music, to: 150 }); break;
      case "hat": this.noise(t, 0.035, 0.22 * e.n, { type: "highpass", f: 7500, dest: this.music }); break;
      case "crash": this.noise(t, 1.4, 0.4, { type: "highpass", f: 5000, dest: this.music }); break;
      case "tom": this.tone("sine", e.n, t, 0.22, 0.7, { dest: this.music, to: e.n * 0.6 }); break;
      case "click": this.tone("square", 1500, t, 0.03, 0.25, { dest: this.music }); break;
      case "bass": this.tone("triangle", NOTE(e.n - 12), t, dur, 0.65, { dest: this.music }); this.tone("sawtooth", NOTE(e.n - 12), t, dur * 0.5, 0.1, { dest: this.music }); break;
      case "chord": this.strum(t, NOTE(e.n), dur, this.music, 0.1); break;
      case "lead": this.strum(t, NOTE(e.n), Math.max(dur, 0.12), this.lead, 0.16, false); break;
    }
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

  // Overdriven guitar. Power chords for rhythm, single notes with a little vibrato for lead.
  strum(t, f, dur, dest, peak, power = true) {
    const c = this.ctx, lp = c.createBiquadFilter(), ws = c.createWaveShaper(), g = c.createGain();
    lp.type = "lowpass"; lp.Q.value = 2;
    lp.frequency.setValueAtTime(power ? 3000 : 4200, t);
    lp.frequency.exponentialRampToValueAtTime(power ? 900 : 1600, t + dur);
    ws.curve = this.drive;
    this.env(g, t, 0.004, peak, dur);
    ws.connect(lp).connect(g).connect(dest);
    for (const m of power ? [1, 1.5, 2] : [1, 2.002]) {
      const o = c.createOscillator();
      o.type = power ? "sawtooth" : "square";
      o.frequency.value = f * m;
      if (!power && dur > 0.4) {
        const lfo = c.createOscillator(), lg = c.createGain();
        lfo.frequency.value = 5.5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + 0.35);
        lfo.connect(lg).connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 0.05);
      }
      o.connect(ws); o.start(t); o.stop(t + dur + 0.05);
    }
  }

  // Crowd of formant voices: cheers rise, boos fall.
  crowd(t, dur, peak, up) {
    for (let i = 0; i < 7; i++) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain(), bp = c.createBiquadFilter();
      const f = up ? 180 + Math.random() * 160 : 110 + Math.random() * 60;
      o.type = "sawtooth";
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(up ? f * 1.25 : f * 0.75, t + dur);
      bp.type = "bandpass"; bp.frequency.value = up ? 900 : 500; bp.Q.value = 3;
      this.env(g, t + Math.random() * 0.15, 0.12, peak / 4, dur);
      o.connect(bp).connect(g).connect(this.sfx);
      o.start(t); o.stop(t + dur + 0.4);
    }
    this.noise(t, dur, peak * 0.6, { f: up ? 2500 : 800, q: 0.5, a: 0.15 });
  }

  // ---------- SFX ----------
  fx(name, k = 1) {
    const c = this.ctx;
    if (!c || c.state !== "running") return;
    const t = c.currentTime + 0.005, r = (a, b) => a + Math.random() * (b - a);
    switch (name) {
      case "damp": {
        const { dampSec, dampGainRatio, dampHz } = tuning.timingCalls;
        this.noise(t, dampSec, dampGainRatio, { f: dampHz });
        break;
      }
      case "miss": this.noise(t, 0.12, 0.5, { f: 300, q: 4 }); this.tone("sawtooth", r(70, 90), t, 0.15, 0.25, { to: 50 }); break;
      case "cheer": this.crowd(t, 1.2 * k, 0.6 * k, true); break;
      case "boo": this.crowd(t, 1.4, 0.7, false); break;
      case "thong": this.noise(t, 0.05, 0.9, { type: "highpass", f: 1500 }); this.tone("sine", 300, t, 0.06, 0.4, { to: 120 }); break;
      case "stubby": for (const f of [2100, 3300]) this.tone("sine", f, t, 0.4, 0.25); this.noise(t, 0.05, 0.4, { f: 5000, q: 3 }); break;
      case "pie": this.noise(t, 0.25, 0.9, { type: "lowpass", f: 500 }); this.tone("sine", 120, t, 0.2, 0.6, { to: 50 }); break;
      case "whoosh": this.noise(t, 0.35, 0.35, { f: 500, q: 1, to: 2500, a: 0.1 }); break;
      case "yell": this.tone("sawtooth", 220, t, 0.5, 0.25, { to: 330 }); this.noise(t, 0.5, 0.2, { f: 1200, q: 2 }); break;
      case "star": [0, 4, 7, 12].forEach((n, i) => this.tone("triangle", NOTE(n + 36 + k), t + i * 0.05, 0.25, 0.3)); break;
      case "tick": this.tone("square", 2000, t, 0.02, 0.2); break;
      case "fail": [7, 6, 5, 4].forEach((n, i) => this.strum(t + i * 0.25, NOTE(n + 12), i === 3 ? 1.6 : 0.25, this.sfx, 0.2)); this.crowd(t + 0.3, 1.6, 0.8, false); break;
      case "win": [0, 4, 7, 12].forEach((n, i) => this.strum(t + i * 0.12, NOTE(n + 12), i === 3 ? 1.6 : 0.2, this.sfx, 0.2)); this.crowd(t + 0.2, 2.2, 0.9, true); break;
    }
  }
}
