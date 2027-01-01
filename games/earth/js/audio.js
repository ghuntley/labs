// Everything heard is synthesised here: wind, a slow generative score and cues.
const midi = (n) => 440 * 2 ** ((n - 69) / 12);
// D lydian-ish progression, voiced wide.
const CHORDS = [[38, 50, 57, 64, 66], [35, 47, 54, 62, 64], [31, 43, 50, 59, 66], [33, 45, 52, 61, 64], [40, 47, 55, 62, 66], [31, 43, 54, 59, 62]];
const SCALE = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86, 88];
const BAR = 8; // seconds per chord

export class Synth {
  constructor(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.3;
    comp.connect(out);
    this.out = comp;
    this.music = this.gain(0.8, comp); this.sfx = this.gain(0.9, comp); this.amb = this.gain(0.8, comp);
    this.duckG = this.gain(1, this.music);
    // reverb
    this.verb = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 4.5), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { lp += (rnd() - lp) * 0.35; d[i] = lp * Math.pow(1 - i / len, 3.2); } }
    this.verb.buffer = ir;
    this.verbIn = this.gain(0.9, this.verb); this.verb.connect(this.gain(0.8, comp));
    this.send = this.gain(0.5, this.verbIn); this.duckG.connect(this.send);
    this.sfxSend = this.gain(0.22, this.verbIn); this.sfx.connect(this.sfxSend);

    const nb = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = rnd();
    this.noise = nb;
    const loop = (type, f, q, dest) => {
      const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true;
      const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const g = this.gain(0, dest); s.connect(fl); fl.connect(g); s.start(0, Math.random() * 2);
      return { f: fl, g };
    };
    this.wind = loop('bandpass', 400, 0.7, this.amb);
    this.rush = loop('bandpass', 1200, 1.2, this.amb);
    this.rumble = loop('lowpass', 140, 0.8, this.amb);
    this.surf = loop('lowpass', 700, 0.3, this.amb);
    // scan hum
    this.hum = ctx.createOscillator(); this.hum.type = 'sine'; this.hum.frequency.value = 220;
    this.hum2 = ctx.createOscillator(); this.hum2.type = 'triangle'; this.hum2.frequency.value = 330;
    this.humG = this.gain(0, this.sfx); this.hum.connect(this.humG); this.hum2.connect(this.gain(0.3, this.humG));
    this.hum.start(); this.hum2.start();
    this.nextBar = 0; this.bar = 0; this.energy = 0;
    this.rnd = Math.random;
  }
  gain(v, dest) { const g = this.ctx.createGain(); g.gain.value = v; if (dest) g.connect(dest); return g; }
  set(p, v, tc = 0.15) { p.setTargetAtTime(v, this.ctx.currentTime, tc); }
  levels(music, sfx) { this.set(this.music.gain, music * 0.55, 0.05); this.set(this.sfx.gain, sfx * 1.8, 0.05); this.set(this.amb.gain, sfx * 0.8, 0.05); }

  // Continuous bed. air 0..1, speed 0..1, sea 0..1
  bed({ air, speed, sea, energy, scan, t }) {
    const gust = 0.75 + 0.25 * Math.sin(t * 0.37) * Math.sin(t * 0.91 + 1);
    this.set(this.wind.g.gain, air * (0.05 + 0.22 * speed) * gust, 0.4);
    this.set(this.wind.f.frequency, 260 + 500 * speed + 120 * gust, 0.4);
    this.set(this.rush.g.gain, (0.15 + 0.85 * air) * speed * speed * 0.09, 0.25);
    this.set(this.rush.f.frequency, 700 + 1800 * speed, 0.3);
    this.set(this.rumble.g.gain, speed * 0.25 * (0.4 + 0.6 * air), 0.4);
    this.set(this.surf.g.gain, sea * 0.12 * (0.6 + 0.4 * Math.sin(t * 0.7)), 0.5);
    this.set(this.humG.gain, scan > 0 ? 0.035 : 0, 0.08);
    if (scan > 0) { this.set(this.hum.frequency, midi(62 + scan * 12), 0.05); this.set(this.hum2.frequency, midi(69 + scan * 12), 0.05); }
    this.energy = energy;
    const now = this.ctx.currentTime;
    if (this.nextBar < now - 1) this.nextBar = now + 0.05;
    while (this.nextBar < now + 0.3) { this.scheduleBar(this.nextBar, this.bar++, energy, air); this.nextBar += BAR / 2; }
  }
  scheduleBar(t, i, energy, air) {
    const ch = CHORDS[Math.floor(i / 2) % CHORDS.length];
    if (i % 2 === 0) {
      ch.forEach((n, k) => this.pad(midi(n), t, BAR, k === 0 ? 0.07 : 0.032, 500 + 900 * energy + 500 * air));
    }
    // sparse bells, denser with energy
    const count = 1 + Math.floor(energy * 5 + this.rnd() * 1.5);
    for (let k = 0; k < count; k++) {
      const step = energy > 0.4 ? (k * (8 / count) | 0) * (BAR / 16) : this.rnd() * (BAR / 2);
      const pool = ch.slice(2).map((n) => n + 12);
      const n = this.rnd() < 0.7 ? pool[(this.rnd() * pool.length) | 0] : SCALE[(this.rnd() * 8) | 0];
      this.bell(midi(n), t + step, 0.035 + this.rnd() * 0.02, 3, this.duckG, (this.rnd() - 0.5) * 1.2);
    }
    if (energy > 0.4) {
      // soft pulse under a descent
      for (let k = 0; k < 8; k++) {
        const tt = t + k * 0.5;
        this.pluck(midi(ch[1 + (k % 4)] + (k > 3 ? 12 : 0)), tt, 0.03 * energy, this.duckG);
        if (k % 2 === 0) this.thump(tt, 0.10 * energy, this.duckG);
      }
    }
  }
  env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  osc(type, f, t, dur, dest, detune = 0) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(dest); o.start(t); o.stop(t + dur + 0.05); return o; }
  pan(v, dest) { if (!this.ctx.createStereoPanner) return dest; const p = this.ctx.createStereoPanner(); p.pan.value = v; p.connect(dest); return p; }
  pad(f, t, dur, vol, cut) {
    const g = this.gain(0, this.duckG), fl = this.ctx.createBiquadFilter();
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(cut * 0.6, t); fl.frequency.linearRampToValueAtTime(cut * 1.3, t + dur * 0.5); fl.frequency.linearRampToValueAtTime(cut * 0.6, t + dur + 2); fl.Q.value = 0.5;
    fl.connect(g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 3); g.gain.setValueAtTime(vol, t + dur - 1); g.gain.linearRampToValueAtTime(0, t + dur + 3.5);
    this.osc('sawtooth', f, t, dur + 3.6, fl, -7); this.osc('sawtooth', f, t, dur + 3.6, fl, 6); this.osc('sine', f, t, dur + 3.6, g, 0);
  }
  bell(f, t, vol, dur, dest = this.sfx, pan = 0) {
    const out = this.pan(pan, dest);
    const g = this.gain(0, out); this.env(g, t, 0.005, vol, dur); this.osc('sine', f, t, dur, g);
    const g2 = this.gain(0, out); this.env(g2, t, 0.003, vol * 0.35, dur * 0.4); this.osc('sine', f * 2.0, t, dur * 0.5, g2);
    const g3 = this.gain(0, out); this.env(g3, t, 0.002, vol * 0.12, dur * 0.2); this.osc('sine', f * 3.01, t, dur * 0.3, g3);
  }
  pluck(f, t, vol, dest = this.sfx) {
    const g = this.gain(0, dest), fl = this.ctx.createBiquadFilter(); fl.type = 'lowpass';
    fl.frequency.setValueAtTime(2400, t); fl.frequency.exponentialRampToValueAtTime(300, t + 0.3); fl.connect(g);
    this.env(g, t, 0.005, vol, 0.45); this.osc('triangle', f, t, 0.5, fl);
  }
  thump(t, vol, dest = this.sfx, f0 = 110, f1 = 42, dur = 0.35) {
    const g = this.gain(0, dest); this.env(g, t, 0.004, vol, dur);
    const o = this.osc('sine', f0, t, dur, g); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7);
  }
  whoosh(t, dur, f0, f1, vol, q = 1.2) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const fl = this.ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.gain(0, this.sfx); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  duck(t, amt = 0.55, dur = 0.5) { const g = this.duckG.gain; g.cancelScheduledValues(t); g.setTargetAtTime(amt, t, 0.03); g.setTargetAtTime(1, t + dur, 0.4); }

  cue(name, arg = 0, t = this.ctx.currentTime) {
    const v = 1 + (Math.random() - 0.5) * 0.08;
    switch (name) {
      case 'gate': {
        const n = SCALE[Math.min(SCALE.length - 1, arg)];
        this.bell(midi(n), t, 0.13, 1.8); this.bell(midi(n + 7), t + 0.06, 0.06, 1.4, this.sfx, 0.3);
        this.whoosh(t, 0.6, 900 * v, 3200, 0.10); this.thump(t, 0.12);
        break;
      }
      case 'perfect': [0, 4, 7, 12].forEach((s, i) => this.bell(midi(SCALE[Math.min(7, arg)] + 12 + s), t + 0.05 + i * 0.05, 0.05, 1.2, this.sfx, (i - 1.5) * 0.4)); break;
      case 'miss': this.whoosh(t, 0.5, 700, 250, 0.08); this.pluck(midi(50), t, 0.08); break;
      case 'count': this.bell(midi(69), t, 0.09, 0.8); break;
      case 'go': [62, 69, 74, 78].forEach((n, i) => this.bell(midi(n), t + i * 0.04, 0.09, 2.2)); this.whoosh(t, 1.4, 300, 2400, 0.14); this.thump(t, 0.2, this.sfx, 90, 35, 0.8); break;
      case 'slip': this.whoosh(t, 0.9, 500, 2600, 0.09, 3); break;
      case 'arrive': this.duck(t, 0.5, 1); [50, 57, 62, 66].forEach((n, i) => this.bell(midi(n + 12), t + i * 0.09, 0.07, 3)); break;
      case 'shutter': this.whoosh(t, 0.05, 3000, 2000, 0.25, 0.8); this.whoosh(t + 0.07, 0.07, 1800, 1200, 0.2, 0.8); break;
      case 'captured':
        this.cue('shutter', 0, t); this.duck(t, 0.4, 1.6);
        [50, 57, 62, 66, 69, 74, 76, 81].forEach((n, i) => this.bell(midi(n), t + 0.15 + i * 0.08, 0.08, 3.5, this.sfx, (i % 2 ? 0.4 : -0.4)));
        this.thump(t + 0.15, 0.22, this.sfx, 80, 36, 1.2);
        break;
      case 'click': this.pluck(midi(81) * v, t, 0.05); break;
      case 'open': this.pluck(midi(74), t, 0.05); this.pluck(midi(81), t + 0.05, 0.04); break;
      case 'close': this.pluck(midi(81), t, 0.04); this.pluck(midi(74), t + 0.05, 0.04); break;
      case 'refuse': this.pluck(midi(52), t, 0.08); this.pluck(midi(51), t + 0.08, 0.07); break;
      case 'launch': this.whoosh(t, 2.6, 200, 1400, 0.12, 0.9); this.bell(midi(62), t, 0.07, 3); this.bell(midi(69), t + 0.12, 0.06, 3); break;
      case 'ping': this.bell(midi(86), t, 0.08, 1.5); this.bell(midi(86), t + 0.18, 0.04, 1.2); break;
      case 'join': this.bell(midi(74), t, 0.05, 1.5); this.bell(midi(81), t + 0.1, 0.05, 1.5); break;
      case 'tick': this.pluck(midi(93), t, 0.025); break;
      case 'stamp': this.cue('shutter', 0, t); [74, 78, 81].forEach((n, i) => this.bell(midi(n), t + 0.1 + i * 0.07, 0.07, 2)); break;
    }
  }
}
