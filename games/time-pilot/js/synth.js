// Web Audio instrument kit and sound effects. Works on live and offline contexts.
const mtof = m => 440 * 2 ** ((m - 69) / 12);
export { mtof };

export class Synth {
  constructor(ctx, out) {
    this.ctx = ctx;
    this.out = ctx.createGain(); this.out.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
    this.out.connect(comp); comp.connect(out);
    this.sfx = ctx.createGain(); this.sfx.connect(this.out);
    this.music = ctx.createGain(); this.music.gain.value = 0.5; this.music.connect(this.out);
    this.duck = ctx.createGain(); this.duck.connect(this.music);

    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let s = 22222;
    for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; }
    this.seed = 99;

    // reverb
    this.verb = ctx.createConvolver();
    const ir = ctx.createBuffer(2, ctx.sampleRate * 1.8, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const ch = ir.getChannelData(c); for (let i = 0; i < ch.length; i++) ch[i] = (this.rnd() * 2 - 1) * (1 - i / ch.length) ** 3; }
    this.verb.buffer = ir;
    const vg = ctx.createGain(); vg.gain.value = 0.5; this.verb.connect(vg); vg.connect(this.out);
    this.sfxVerb = ctx.createGain(); this.sfxVerb.gain.value = 0.25; this.sfxVerb.connect(this.verb);
    this.musVerb = ctx.createGain(); this.musVerb.gain.value = 0.35; this.musVerb.connect(this.verb);
    // echo for leads
    this.echo = ctx.createDelay(1); this.echo.delayTime.value = 0.33;
    const fb = ctx.createGain(); fb.gain.value = 0.32; const lp = ctx.createBiquadFilter(); lp.frequency.value = 2400;
    this.echo.connect(lp); lp.connect(fb); fb.connect(this.echo); lp.connect(this.duck);
    this.last = {};
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  vary(x, amt = 0.07) { return x * (1 + (this.rnd() * 2 - 1) * amt); }

  dest(node, o) {
    let n = node;
    if (o.pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); n.connect(p); n = p; }
    n.connect(o.bus || this.sfx);
    if (o.verb) n.connect(o.bus ? this.musVerb : this.sfxVerb);
    if (o.echo) n.connect(this.echo);
  }

  tone(t, f, dur, o = {}) {
    const c = this.ctx, osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(10, o.to), t + (o.glide || dur));
    if (o.detune) osc.detune.value = o.detune;
    const v = o.vol ?? 0.1, a = o.a ?? 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    if (o.hold) { g.gain.setValueAtTime(v, t + Math.max(a, dur * o.hold)); }
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let n = osc;
    if (o.lp) {
      const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(o.lp, t); fl.Q.value = o.q || 1;
      if (o.lpTo) fl.frequency.exponentialRampToValueAtTime(o.lpTo, t + dur);
      osc.connect(fl); n = fl;
    }
    n.connect(g); this.dest(g, o);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  hiss(t, dur, o = {}) {
    const c = this.ctx, src = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise; src.loop = true;
    fl.type = o.type || 'lowpass'; fl.frequency.setValueAtTime(o.f || 1000, t); fl.Q.value = o.q || 0.8;
    if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    const v = o.vol ?? 0.2, a = o.a ?? 0.003;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); this.dest(g, o);
    src.start(t, this.rnd() * 1.5); src.stop(t + dur + 0.02);
  }

  // ---- drums & voices
  kick(t, v = 0.5, bus = this.duck) { this.tone(t, 150, 0.28, { type: 'sine', to: 42, glide: 0.12, vol: v, bus }); this.hiss(t, 0.02, { f: 3000, vol: v * 0.3, bus }); }
  snare(t, v = 0.25, bus = this.duck) { this.hiss(t, 0.18, { type: 'bandpass', f: 1900, vol: v, bus, verb: 1 }); this.tone(t, 210, 0.1, { type: 'triangle', to: 150, vol: v * 0.8, bus }); }
  hat(t, v = 0.08, open = false, bus = this.duck) { this.hiss(t, open ? 0.22 : 0.04, { type: 'highpass', f: 7500, vol: v, bus }); }
  tom(t, f = 110, v = 0.3, bus = this.duck) { this.tone(t, f * 1.5, 0.3, { type: 'sine', to: f, glide: 0.08, vol: v, bus, verb: 1 }); }

  duckMusic(t, depth = 0.5, len = 0.5) {
    const g = this.duck.gain;
    g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.02); g.setTargetAtTime(1, t + len, 0.25);
  }

  // ---- effects. Returns false if throttled.
  play(name, t = this.ctx.currentTime, o = {}) {
    const gap = GAPS[name] || 0.03;
    if (this.last[name] !== undefined && t - this.last[name] < gap && t >= this.last[name]) return false;
    this.last[name] = t;
    const fn = SFX[name];
    if (fn) fn(this, t, o);
    return true;
  }
}

const GAPS = { shoot: 0.05, hit: 0.05, boom: 0.05, pop: 0.05, graze: 0.08, enemyShot: 0.12, warn: 0.3, refuse: 0.25, tick: 0.04 };
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

function arp(s, t, notes, step, o) { notes.forEach((n, i) => s.tone(t + i * step, mtof(n), o.dur || step * 1.8, o)); }
function boom(s, t, size, pan) {
  s.hiss(t, 0.5 * size + 0.2, { f: s.vary(2600), to: 80, vol: 0.26 * Math.min(1.5, 0.6 + size * 0.4), pan, verb: size > 1 });
  s.tone(t, s.vary(130), 0.35 * size + 0.1, { type: 'sine', to: 32, vol: 0.32 * Math.min(1.4, size), pan });
  s.hiss(t, 0.08, { type: 'highpass', f: 2500, vol: 0.12, pan });
}

const SFX = {
  shoot(s, t, o) {
    const f = s.vary(o.hot ? 1250 : 980, 0.04);
    s.tone(t, f, 0.07, { type: 'square', to: f * 0.35, vol: 0.045, lp: 3500 });
    s.tone(t, f * 1.5, 0.04, { type: 'triangle', to: f * 0.6, vol: 0.07 });
  },
  hit(s, t, o) { s.tone(t, s.vary(o.heavy ? 320 : 620, 0.12), 0.05, { type: 'square', to: 180, vol: 0.06, lp: 2500, pan: o.pan }); s.hiss(t, 0.03, { type: 'highpass', f: 4000, vol: 0.05, pan: o.pan }); },
  boom(s, t, o) {
    boom(s, t, 0.8, o.pan);
    const n = 72 + PENTA[Math.min(PENTA.length - 1, o.chain || 0)];
    s.tone(t, mtof(n), 0.12, { type: 'triangle', vol: 0.07, pan: o.pan });
  },
  bigBoom(s, t, o) { boom(s, t, 1.8, o.pan); boom(s, t + 0.12, 1.2, o.pan); boom(s, t + 0.27, 1, o.pan); s.duckMusic(t, 0.6, 0.3); },
  pop(s, t, o) { s.hiss(t, 0.15, { f: 3000, to: 300, vol: 0.14, pan: o.pan }); s.tone(t, s.vary(500), 0.08, { type: 'triangle', to: 1200, vol: 0.05, pan: o.pan }); },
  enemyShot(s, t, o) { s.tone(t, s.vary(300), 0.12, { type: 'sawtooth', to: 140, vol: 0.03, lp: 1200, pan: o.pan }); },
  missile(s, t, o) { s.hiss(t, 0.6, { type: 'bandpass', f: 600, to: 2400, q: 2, vol: 0.25, a: 0.05, pan: o.pan }); },
  warn(s, t, o) { s.tone(t, 1400, 0.05, { type: 'sine', vol: 0.025, pan: o.pan }); },
  roll(s, t) { s.hiss(t, 0.4, { type: 'bandpass', f: 400, to: 3000, q: 1.5, vol: 0.5, a: 0.08 }); s.tone(t, 300, 0.3, { type: 'sine', to: 900, vol: 0.12 }); },
  refuse(s, t) { s.tone(t, 140, 0.08, { type: 'square', vol: 0.04, lp: 800 }); },
  graze(s, t) { s.tone(t, s.vary(2400), 0.06, { type: 'sine', to: 3200, vol: 0.025 }); },
  rescue(s, t, o) {
    const b = 72 + [0, 2, 4, 5, 7][Math.min(4, (o.chain || 1) - 1)];
    arp(s, t, [b, b + 4, b + 7, b + 12, b + 16], 0.055, { type: 'triangle', vol: 0.13, dur: 0.25, verb: 1 });
    arp(s, t, [b + 12, b + 16, b + 19, b + 24], 0.055, { type: 'square', vol: 0.025, dur: 0.12, lp: 4000 });
  },
  squadron(s, t) { arp(s, t, [67, 72, 76, 79, 84], 0.07, { type: 'square', vol: 0.08, dur: 0.2, lp: 3000, verb: 1 }); arp(s, t + 0.35, [88], 0.1, { type: 'triangle', vol: 0.12, dur: 0.6, verb: 1 }); },
  extraLife(s, t) { arp(s, t, [76, 79, 88, 84, 86, 91], 0.08, { type: 'square', vol: 0.05, dur: 0.14, lp: 4000, verb: 1 }); },
  death(s, t) {
    boom(s, t, 2.2); s.tone(t, 700, 0.9, { type: 'sawtooth', to: 50, vol: 0.09, lp: 2000 });
    s.duckMusic(t, 0.3, 1.0);
  },
  shield(s, t) { s.tone(t, 1200, 0.3, { type: 'sine', to: 200, vol: 0.12 }); s.hiss(t, 0.3, { type: 'highpass', f: 3000, vol: 0.12 }); },
  respawn(s, t) { s.tone(t, 200, 0.4, { type: 'triangle', to: 800, vol: 0.08 }); },
  overWarn(s, t) { for (let i = 0; i < 3; i++) s.tone(t + i * 0.12, 880, 0.07, { type: 'square', vol: 0.03, lp: 2500 }); },
  alarm(s, t) {
    for (let i = 0; i < 4; i++) {
      s.tone(t + i * 0.6, 440, 0.55, { type: 'sawtooth', to: 660, glide: 0.4, vol: 0.06, lp: 1800, a: 0.05, hold: 0.7, verb: 1 });
      s.tone(t + i * 0.6, 443, 0.55, { type: 'square', to: 664, glide: 0.4, vol: 0.03, lp: 1200, a: 0.05, hold: 0.7 });
    }
  },
  charge(s, t, o) { s.tone(t, 110, 0.7, { type: 'sawtooth', to: 440, vol: 0.06, lp: 600, lpTo: 2500, a: 0.3, pan: o.pan }); },
  bossFire(s, t, o) { s.tone(t, 180, 0.3, { type: 'sawtooth', to: 50, vol: 0.12, lp: 1200, pan: o.pan }); s.hiss(t, 0.3, { f: 1500, to: 200, vol: 0.18, pan: o.pan }); },
  bossDown(s, t) {
    s.duckMusic(t, 0.15, 3);
    boom(s, t, 3);
    for (let i = 1; i < 12; i++) boom(s, t + i * 0.18 + s.rnd() * 0.05, 1 + s.rnd(), s.rnd() * 1.6 - 0.8);
    boom(s, t + 2.3, 3.5); s.tone(t + 2.3, 90, 1.8, { type: 'sine', to: 25, vol: 0.5 });
  },
  clear(s, t) {
    const seq = [[72, 0], [76, 0.12], [79, 0.24], [84, 0.36], [83, 0.6], [84, 0.72]];
    for (const [n, d] of seq) { s.tone(t + d, mtof(n), d > 0.7 ? 1.2 : 0.2, { type: 'square', vol: 0.05, lp: 3000, verb: 1, hold: 0.5 }); s.tone(t + d, mtof(n - 12), d > 0.7 ? 1.2 : 0.2, { type: 'sawtooth', vol: 0.05, lp: 1500, hold: 0.5 }); }
  },
  warp(s, t) {
    s.tone(t, 80, 2.4, { type: 'sawtooth', to: 1600, vol: 0.07, lp: 400, lpTo: 5000, a: 1.2 });
    s.tone(t, 120, 2.4, { type: 'sine', to: 2400, vol: 0.08, a: 1.0 });
    s.hiss(t, 2.6, { type: 'bandpass', f: 300, to: 6000, q: 1, vol: 0.25, a: 1.8, verb: 1 });
    for (let i = 0; i < 12; i++) s.tone(t + 2.2 * Math.sqrt(i / 12), 1800, 0.03, { type: 'square', vol: 0.03 });
  },
  arrive(s, t) { boom(s, t, 1.5); s.hiss(t, 1.2, { type: 'highpass', f: 5000, to: 500, vol: 0.1, verb: 1 }); },
  gameOver(s, t) { arp(s, t, [67, 63, 60, 55], 0.28, { type: 'triangle', vol: 0.14, dur: 0.6, verb: 1 }); s.tone(t + 0.84, mtof(43), 1.6, { type: 'sawtooth', vol: 0.06, lp: 600, hold: 0.4 }); },
  click(s, t) { s.tone(t, 660, 0.06, { type: 'square', to: 990, vol: 0.04, lp: 3000 }); },
  back(s, t) { s.tone(t, 660, 0.07, { type: 'square', to: 440, vol: 0.035, lp: 3000 }); },
  start(s, t) { arp(s, t, [60, 67, 72, 79], 0.06, { type: 'square', vol: 0.05, dur: 0.2, lp: 3000, verb: 1 }); s.hiss(t, 0.6, { type: 'bandpass', f: 500, to: 4000, vol: 0.12, a: 0.2 }); },
  join(s, t) { arp(s, t, [72, 79, 84], 0.08, { type: 'sine', vol: 0.12, dur: 0.3, verb: 1 }); },
  link(s, t) { s.tone(t, 990, 0.15, { type: 'sine', to: 1320, vol: 0.03 }); },
  tick(s, t) { s.tone(t, 1500, 0.02, { type: 'square', vol: 0.015 }); },
};
