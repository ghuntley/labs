// Web Audio: pub-rock + didgeridoo backing track and synthesised SFX.
export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem("roo.mute") === "1";
    this.intensity = 0;
    this.step = 0;
    this.next = 0;
    this.playing = false;
  }

  start() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = (this.ctx = new AC());
      this.master = c.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      this.master.connect(comp).connect(c.destination);
      this.music = c.createGain();
      this.music.gain.value = 0.42;
      this.music.connect(this.master);
      this.sfx = c.createGain();
      this.sfx.gain.value = 0.9;
      this.sfx.connect(this.master);
      const len = c.sampleRate;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.dist = this.makeCurve(60);
      this.didge();
      this.next = c.currentTime + 0.1;
    }
    this.ctx.resume?.();
    this.playing = true;
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem("roo.mute", this.muted ? "1" : "0");
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.02);
    return this.muted;
  }

  makeCurve(k) {
    const n = 2048, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / n) * 2 - 1; curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x)); }
    return curve;
  }

  env(g, t, a, peak, d, end = 0.0001) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(end, t + a + d);
  }

  osc(type, f, t, dur, peak, dest = this.sfx, a = 0.005) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    this.env(g, t, a, peak, dur);
    o.connect(g).connect(dest);
    o.start(t); o.stop(t + a + dur + 0.05);
    return o;
  }

  noise(t, dur, peak, { type = "bandpass", f = 1000, q = 1, dest = this.sfx, a = 0.002, sweep } = {}) {
    const s = this.ctx.createBufferSource(), fl = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noiseBuf; s.loop = true;
    fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (sweep) fl.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    this.env(g, t, a, peak, dur);
    s.connect(fl).connect(g).connect(dest);
    s.start(t, Math.random()); s.stop(t + a + dur + 0.05);
  }

  // Droning didgeridoo: low saw through moving vocal formants.
  didge() {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = "sawtooth"; o.frequency.value = 65.4;
    const pre = c.createGain(); pre.gain.value = 0.5;
    this.didgeGain = c.createGain(); this.didgeGain.gain.value = 0.0;
    o.connect(pre);
    for (const [f, q, g] of [[180, 8, 1], [480, 10, 0.6], [1150, 12, 0.25]]) {
      const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f; bp.Q.value = q;
      const lfo = c.createOscillator(), lg = c.createGain();
      lfo.frequency.value = 0.35 + Math.random() * 0.4; lg.gain.value = f * 0.35;
      lfo.connect(lg).connect(bp.frequency); lfo.start();
      const gg = c.createGain(); gg.gain.value = g;
      pre.connect(bp).connect(gg).connect(this.didgeGain);
    }
    this.didgeGain.connect(this.music);
    o.start();
    this.didgeOsc = o;
  }

  // 128 BPM pub rock in E: kick, snare, hats, bass and distorted power chords.
  tick() {
    if (!this.ctx || !this.playing) return;
    const c = this.ctx, spb = 60 / 128 / 4;
    const roots = [41.2, 41.2, 49.0, 55.0];
    while (this.next < c.currentTime + 0.15) {
      const t = this.next, s = this.step % 16, bar = Math.floor(this.step / 16) % 4, I = this.intensity;
      const root = roots[bar];
      this.didgeGain.gain.setTargetAtTime(0.5 + (s % 8 === 0 ? 0.35 : 0), t, 0.04);
      if (s % 4 === 0) this.didgeOsc.frequency.setTargetAtTime(root * (s === 0 ? 1.58 : 1.585), t, 0.05);
      if (I > 0) {
        if (s === 0 || s === 8 || (I > 1 && s === 10)) { const o = this.osc("sine", 140, t, 0.32, 0.9, this.music); o.frequency.exponentialRampToValueAtTime(42, t + 0.2); }
        if (s === 4 || s === 12) { this.noise(t, 0.16, 0.5, { f: 1800, q: 0.7, dest: this.music }); this.osc("triangle", 190, t, 0.08, 0.3, this.music); }
        if (s % 2 === 0) this.noise(t, s % 4 === 2 ? 0.08 : 0.03, 0.12, { type: "highpass", f: 7000, dest: this.music });
        if (s % 2 === 0 || I > 1) {
          const o = this.osc("sawtooth", root * 2, t, 0.11, 0.22, this.bassBus());
          o.detune.value = s % 4 === 0 ? 0 : 1200 * (s % 8 === 6 ? 1 : 0);
        }
        if (I > 1 && (s === 0 || s === 6 || s === 12)) this.chord(t, root * 4, s === 0 ? 0.42 : 0.24);
      }
      this.next += spb;
      this.step++;
    }
  }

  bassBus() {
    if (!this._bass) {
      const f = this.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 520; f.Q.value = 4;
      f.connect(this.music); this._bass = f;
    }
    return this._bass;
  }

  chord(t, f, dur) {
    const c = this.ctx, ws = c.createWaveShaper(), lp = c.createBiquadFilter(), g = c.createGain();
    ws.curve = this.dist; lp.type = "lowpass"; lp.frequency.value = 2600;
    this.env(g, t, 0.005, 0.13, dur);
    ws.connect(lp).connect(g).connect(this.music);
    for (const m of [1, 1.4983, 2]) for (const d of [-9, 9]) {
      const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = f * m; o.detune.value = d;
      o.connect(ws); o.start(t); o.stop(t + dur + 0.1);
    }
  }

  play(name, k = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    switch (name) {
      case "whoosh": this.noise(t, 0.16, 0.25, { f: 600, q: 1.2, sweep: 2400 }); break;
      case "jab": this.noise(t, 0.07, 0.8 * k, { type: "lowpass", f: 1600 }); this.osc("sine", 160, t, 0.09, 0.7 * k).frequency.exponentialRampToValueAtTime(60, t + 0.08); break;
      case "hook": this.noise(t, 0.14, 1.0 * k, { type: "lowpass", f: 1100 }); this.osc("sine", 120, t, 0.2, 1 * k).frequency.exponentialRampToValueAtTime(38, t + 0.18); break;
      case "block": this.noise(t, 0.06, 0.6, { f: 2600, q: 3 }); this.osc("square", 320, t, 0.05, 0.12); break;
      case "hurt": this.noise(t, 0.2, 0.9, { type: "lowpass", f: 900 }); this.osc("sawtooth", 90, t, 0.25, 0.35).frequency.exponentialRampToValueAtTime(30, t + 0.25); break;
      case "kick": this.osc("sine", 90, t, 0.5, 1.2).frequency.exponentialRampToValueAtTime(25, t + 0.45); this.noise(t, 0.35, 1.0, { type: "lowpass", f: 700 }); break;
      case "boing": { const o = this.osc("triangle", 180, t, 0.45, 0.4); o.frequency.exponentialRampToValueAtTime(720, t + 0.12); o.frequency.exponentialRampToValueAtTime(160, t + 0.4); break; }
      case "horn": for (const f of [349, 440]) { const o = this.osc("sawtooth", f, t, 0.55, 0.18, this.sfx, 0.02); o.frequency.setValueAtTime(f, t + 0.3); this.osc("sawtooth", f, t + 0.65, 0.7, 0.18, this.sfx, 0.02); } break;
      case "crowd": this.noise(t, 1.6 * k, 0.35 * k, { f: 900, q: 0.4, a: 0.25 }); this.noise(t, 1.2 * k, 0.18 * k, { f: 2400, q: 0.8, a: 0.2 }); break;
      case "galah": for (let i = 0; i < 3; i++) { const o = this.osc("square", 1400 + Math.random() * 600, t + i * 0.11, 0.08, 0.08); o.frequency.exponentialRampToValueAtTime(700, t + i * 0.11 + 0.08); } break;
      case "magpie": for (let i = 0; i < 6; i++) { const o = this.osc("sine", 900 + Math.random() * 900, t + i * 0.09, 0.1, 0.16); o.frequency.exponentialRampToValueAtTime(1400 + Math.random() * 1200, t + i * 0.09 + 0.09); } break;
      case "nom": for (let i = 0; i < 3; i++) this.noise(t + i * 0.18, 0.08, 0.5, { type: "lowpass", f: 500 }); break;
      case "slurp": { const o = this.osc("sine", 300, t, 0.4, 0.3); o.frequency.exponentialRampToValueAtTime(900, t + 0.35); break; }
      case "thwack": this.noise(t, 0.09, 1.0, { f: 2200, q: 2 }); this.osc("square", 220, t, 0.06, 0.25); break;
      case "smash": this.noise(t, 0.5, 0.9, { type: "highpass", f: 3000 }); for (let i = 0; i < 6; i++) this.osc("sine", 2000 + Math.random() * 3000, t + Math.random() * 0.25, 0.08, 0.12); break;
      case "ko": this.osc("sine", 70, t, 1.6, 1.3).frequency.exponentialRampToValueAtTime(20, t + 1.5); this.noise(t, 1.2, 0.7, { type: "lowpass", f: 400 }); break;
      case "bonk": { const o = this.osc("square", 600, t, 0.2, 0.25); o.frequency.exponentialRampToValueAtTime(150, t + 0.2); break; }
    }
  }
}
