// All sound is synthesized here. Works on live and offline audio contexts.

export const midi = n => 440 * 2 ** ((n - 69) / 12);
// D dorian-ish / lydian colour. Pentatonic ladder for pickups.
export const LADDER = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86, 88];

export function makeBus(ctx, dest) {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
  comp.connect(dest);
  const sfx = ctx.createGain(), music = ctx.createGain(), duck = ctx.createGain();
  sfx.gain.value = 0.9; music.gain.value = 0.5;
  sfx.connect(comp); music.connect(duck); duck.connect(comp);

  // reverb from a generated impulse
  const len = Math.floor(ctx.sampleRate * 2.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  let seed = 12345; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { lp += (rnd() - lp) * 0.35; d[i] = lp * (1 - i / len) ** 3; } }
  const verb = ctx.createConvolver(); verb.buffer = ir;
  const verbOut = ctx.createGain(); verbOut.gain.value = 0.55; verb.connect(verbOut); verbOut.connect(comp);
  const send = ctx.createGain(); send.gain.value = 0.22; sfx.connect(send); send.connect(verb);
  const msend = ctx.createGain(); msend.gain.value = 0.5; music.connect(msend); msend.connect(verb);

  const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = rnd();

  // echo for plucks
  const delay = ctx.createDelay(1.5), fb = ctx.createGain(), dl = ctx.createBiquadFilter(), dOut = ctx.createGain();
  delay.delayTime.value = 0.36; fb.gain.value = 0.38; dl.type = 'lowpass'; dl.frequency.value = 2200; dOut.gain.value = 0.5;
  delay.connect(dl); dl.connect(fb); fb.connect(delay); dl.connect(dOut); dOut.connect(duck);
  return { ctx, sfx, music, duck, verb, noise: nb, delay, comp, rnd: Math.random };
}

function out(bus, node, dest, pan) {
  if (pan && bus.ctx.createStereoPanner) { const p = bus.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); node.connect(p); p.connect(dest); }
  else node.connect(dest);
}

export function tone(bus, t, f, dur, o = {}) {
  const { ctx } = bus;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(f, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(8, o.to), t + (o.glide || dur));
  if (o.detune) osc.detune.value = o.detune;
  const a = o.attack ?? 0.004, v = o.vol ?? 0.2;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  if (o.hold) g.gain.setValueAtTime(v, t + a + o.hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node = osc;
  if (o.lp) {
    const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(o.lp, t); fl.Q.value = o.q || 0.7;
    if (o.lpTo) fl.frequency.exponentialRampToValueAtTime(o.lpTo, t + dur);
    osc.connect(fl); node = fl;
  }
  node.connect(g);
  out(bus, g, o.dest || bus.sfx, o.pan);
  if (o.echo) g.connect(bus.delay);
  osc.start(t); osc.stop(t + dur + 0.05);
  return osc;
}

export function hiss(bus, t, dur, o = {}) {
  const { ctx } = bus;
  const src = ctx.createBufferSource(); src.buffer = bus.noise; src.loop = true;
  const fl = ctx.createBiquadFilter(); fl.type = o.type || 'bandpass'; fl.Q.value = o.q ?? 1;
  fl.frequency.setValueAtTime(o.f || 1000, t);
  if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  const g = ctx.createGain(), a = o.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.vol ?? 0.2, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(fl); fl.connect(g); out(bus, g, o.dest || bus.sfx, o.pan);
  src.start(t, (o.offset ?? bus.rnd()) * 1.5); src.stop(t + dur + 0.05);
}

export function bell(bus, t, n, vol = 0.12, dur = 1.2, o = {}) {
  const f = midi(n);
  tone(bus, t, f, dur, { vol, ...o });
  tone(bus, t, f * 2.0, dur * 0.6, { vol: vol * 0.35, pan: o.pan, dest: o.dest });
  tone(bus, t, f * 3.01, dur * 0.3, { vol: vol * 0.14, pan: o.pan, dest: o.dest });
  tone(bus, t, f * 4.17, dur * 0.12, { vol: vol * 0.08, pan: o.pan, dest: o.dest });
}

function duck(bus, t, depth = 0.55, len = 0.5) {
  const g = bus.duck.gain;
  g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.02); g.setTargetAtTime(1, t + len, 0.3);
}

// name -> (bus, t, k, pan). k is an intensity or index depending on the cue.
export const CUES = {
  drive(b, t, k = 0.7, pan = 0) {
    const v = 0.94 + b.rnd() * 0.12, a = 0.5 + k * 0.5;
    hiss(b, t, 0.05, { f: 3200 * v, q: 1.2, vol: 0.5 * a, attack: 0.001, pan });
    tone(b, t, 1900 * v, 0.09, { to: 900, vol: 0.16 * a, attack: 0.001, type: 'triangle', pan });
    tone(b, t, 2600 * v, 0.25, { vol: 0.05 * a, attack: 0.001, pan }); // titanium ring
    tone(b, t, 170, 0.22, { to: 48, vol: 0.5 * a, attack: 0.002 });
    hiss(b, t + 0.01, 0.5 + k * 0.4, { f: 500, to: 2600, q: 1.5, vol: 0.16 * a, attack: 0.06, pan });
    tone(b, t, 220 * v, 0.5, { to: 660 * v, vol: 0.05 * a, attack: 0.03, type: 'triangle', pan });
  },
  putt(b, t, k = 0.5, pan = 0) {
    const v = 0.95 + b.rnd() * 0.1;
    tone(b, t, 900 * v, 0.06, { to: 600, vol: 0.22, attack: 0.001, type: 'triangle', pan });
    tone(b, t, 240 * v, 0.08, { to: 160, vol: 0.25, attack: 0.001 });
    hiss(b, t, 0.025, { f: 2400, vol: 0.2, attack: 0.001 });
  },
  tick(b, t, k = 0) { tone(b, t, 500 + k * 900, 0.03, { vol: 0.035, type: 'triangle', attack: 0.002 }); },
  grab(b, t) { tone(b, t, 300, 0.08, { to: 420, vol: 0.07 }); },
  cancel(b, t) { tone(b, t, 420, 0.1, { to: 260, vol: 0.07 }); },
  land(b, t, k = 0.5, pan = 0) {
    const v = 0.9 + b.rnd() * 0.2;
    tone(b, t, 150 * v, 0.16, { to: 60, vol: 0.25 + k * 0.3, attack: 0.002, pan });
    hiss(b, t, 0.12, { f: 700 * v, type: 'lowpass', vol: 0.3 * (0.5 + k), attack: 0.002, pan });
    tone(b, t + 0.13, 170 * v, 0.08, { to: 90, vol: 0.1 * (0.5 + k), pan });
  },
  sand(b, t, k, pan = 0) { hiss(b, t, 0.35, { f: 1800, to: 500, vol: 0.3, attack: 0.01, q: 0.6, pan }); tone(b, t, 110, 0.12, { to: 60, vol: 0.25 }); },
  ice(b, t, k, pan = 0) { tone(b, t, 2100, 0.3, { vol: 0.08, pan }); tone(b, t, 3170, 0.2, { vol: 0.05, pan }); hiss(b, t, 0.5, { f: 5000, type: 'highpass', vol: 0.08, attack: 0.02 }); },
  anchor(b, t, k, pan = 0) {
    tone(b, t, 880, 0.35, { to: 220, vol: 0.09, pan });
    tone(b, t, 1320, 0.25, { to: 330, vol: 0.04, type: 'triangle', pan });
    hiss(b, t, 0.25, { f: 3000, to: 400, vol: 0.1, q: 2 });
    bell(b, t + 0.16, 74, 0.05, 0.6, { pan });
  },
  drop(b, t) { tone(b, t, 1200, 0.18, { to: 300, vol: 0.12, type: 'triangle' }); hiss(b, t, 0.15, { f: 4000, to: 800, vol: 0.15 }); },
  bounce(b, t, k = 0.5, pan = 0) {
    const v = 0.85 + b.rnd() * 0.3, a = Math.min(1, 0.3 + k);
    tone(b, t, 320 * v, 0.12, { to: 140, vol: 0.25 * a, type: 'triangle', attack: 0.001, pan });
    hiss(b, t, 0.08, { f: 1400 * v, vol: 0.25 * a, attack: 0.001, pan });
    tone(b, t, 1250 * v, 0.18, { vol: 0.04 * a, pan });
  },
  bump(b, t, k, pan = 0) { tone(b, t, 200, 0.3, { to: 900, glide: 0.12, vol: 0.2, type: 'square', lp: 2500, pan }); tone(b, t, 1320, 0.3, { vol: 0.08 }); },
  mote(b, t, k = 0, pan = 0) { const i = Math.max(0, Math.min(8, 4 + Math.round(k) * 2)); bell(b, t, LADDER[i], 0.11, 0.9, { pan, echo: true }); bell(b, t + 0.07, LADDER[i + 2], 0.09, 1.0, { pan }); },
  comet(b, t) { [0, 2, 4, 5, 7, 9].forEach((s, i) => bell(b, t + i * 0.055, LADDER[s] + 12 * (i > 3 ? 0 : 0), 0.1, 1.4, { pan: (i - 2.5) / 4, echo: true })); duck(b, t); },
  portal(b, t, k, pan = 0) {
    tone(b, t, 180, 0.4, { to: 1400, vol: 0.14, pan }); tone(b, t + 0.05, 1400, 0.4, { to: 240, vol: 0.1, type: 'triangle', pan: -pan });
    hiss(b, t, 0.45, { f: 300, to: 5000, q: 4, vol: 0.2, attack: 0.1 });
  },
  gate(b, t, k, pan = 0) { tone(b, t, 200, 0.5, { to: 1200, vol: 0.12, type: 'sawtooth', lp: 800, lpTo: 5000, pan }); hiss(b, t, 0.6, { f: 600, to: 6000, vol: 0.18, attack: 0.05, q: 2 }); bell(b, t + 0.05, 81, 0.07, 0.7); },
  sling(b, t, k = 0.5, pan = 0) {
    hiss(b, t, 0.8, { f: 300, to: 4500, q: 2.5, vol: 0.25, attack: 0.12, pan });
    tone(b, t, 110, 0.7, { to: 440, vol: 0.16, type: 'sawtooth', lp: 600, lpTo: 3000, attack: 0.08 });
    tone(b, t, 65, 0.6, { to: 40, vol: 0.35, attack: 0.01 });
    bell(b, t + 0.1, 81, 0.06 + k * 0.04, 1, { echo: true, pan }); bell(b, t + 0.16, 88, 0.05, 1, { pan });
  },
  skim(b, t) { hiss(b, t, 0.9, { f: 2400, to: 200, q: 3, vol: 0.22, attack: 0.08 }); tone(b, t, 600, 0.8, { to: 90, vol: 0.1, attack: 0.05 }); tone(b, t, 55, 0.9, { vol: 0.3, attack: 0.1 }); },
  dust(b, t) { hiss(b, t, 0.7, { f: 500, to: 250, vol: 0.15, attack: 0.15, q: 0.8 }); },
  lip(b, t) { [0, 0.06, 0.13].forEach((d, i) => tone(b, t + d, 700 - i * 60, 0.05, { vol: 0.15, type: 'triangle' })); },
  sink(b, t, k = 1) {
    // rattle in the cup, then the drop
    [0, 0.07, 0.125, 0.165].forEach((d, i) => { tone(b, t + d, 520 + i * 40, 0.06, { to: 380, vol: 0.2 - i * 0.03, type: 'triangle', attack: 0.001 }); hiss(b, t + d, 0.03, { f: 1800, vol: 0.15, attack: 0.001 }); });
    tone(b, t + 0.2, 190, 0.25, { to: 95, vol: 0.45, attack: 0.002 });
    tone(b, t + 0.2, 1040, 0.12, { vol: 0.06 });
    const seq = k >= 3 ? [0, 2, 3, 5, 7, 8, 10] : k >= 2 ? [0, 2, 3, 5, 7] : k >= 1 ? [0, 2, 4, 5] : [2, 0];
    seq.forEach((s, i) => bell(b, t + 0.32 + i * 0.085, LADDER[s] + (k >= 1 ? 12 : 0) - (k >= 1 ? 12 : 0), 0.1, 1.6, { pan: (i % 2 ? 0.3 : -0.3), echo: true }));
    if (k >= 2) { [50, 57, 62, 66, 69].forEach(n => tone(b, t + 0.35, midi(n), 2.4, { vol: 0.05, attack: 0.08, type: 'sawtooth', lp: 2400, lpTo: 400 })); hiss(b, t + 0.3, 1.6, { f: 6000, type: 'highpass', vol: 0.06, attack: 0.3 }); }
    if (k >= 3) { tone(b, t + 0.3, 110, 1.5, { to: 40, vol: 0.5 }); [74, 78, 81, 86].forEach((n, i) => bell(b, t + 1.0 + i * 0.03, n, 0.08, 2.5)); }
    // distant applause
    if (k >= 1) for (let i = 0; i < 10 + k * 14; i++) hiss(b, t + 0.45 + b.rnd() * (0.8 + k * 0.5), 0.04, { f: 1200 + b.rnd() * 1800, vol: 0.05, q: 1.5, pan: b.rnd() * 1.6 - 0.8, attack: 0.002 });
    duck(b, t + 0.2, 0.5, 1.2);
  },
  horizon(b, t) {
    tone(b, t, 700, 1.5, { to: 28, vol: 0.22, type: 'sawtooth', lp: 3000, lpTo: 80, attack: 0.01 });
    tone(b, t, 1050, 1.3, { to: 40, vol: 0.1, attack: 0.01 });
    tone(b, t + 0.1, 90, 1.6, { to: 24, vol: 0.6, attack: 0.05 });
    hiss(b, t, 1.4, { f: 3000, to: 60, q: 2, vol: 0.3, attack: 0.05 });
    duck(b, t, 0.35, 1.3);
  },
  lost(b, t) { tone(b, t, 520, 0.7, { to: 130, vol: 0.12, type: 'triangle' }); bell(b, t + 0.25, 69, 0.07, 0.8); bell(b, t + 0.45, 65, 0.07, 1.2); duck(b, t, 0.6, 0.8); },
  zap(b, t) { hiss(b, t, 0.5, { f: 5000, to: 300, vol: 0.35, type: 'lowpass' }); tone(b, t, 1800, 0.4, { to: 60, vol: 0.15, type: 'sawtooth', lp: 4000 }); tone(b, t, 80, 0.5, { to: 30, vol: 0.5 }); duck(b, t); },
  respawn(b, t) { tone(b, t, 300, 0.25, { to: 600, vol: 0.07, attack: 0.03 }); bell(b, t + 0.12, 74, 0.04, 0.5); },
  style(b, t, k = 0) { bell(b, t, LADDER[5 + (Math.round(k) % 3)], 0.07, 0.8, { echo: true }); bell(b, t + 0.06, LADDER[7 + (Math.round(k) % 3)], 0.06, 0.9); },
  ui(b, t) { tone(b, t, 660, 0.07, { to: 880, vol: 0.08, type: 'triangle' }); },
  back(b, t) { tone(b, t, 660, 0.08, { to: 440, vol: 0.07, type: 'triangle' }); },
  deny(b, t) { tone(b, t, 150, 0.12, { vol: 0.12, type: 'square', lp: 700 }); tone(b, t + 0.09, 140, 0.12, { vol: 0.1, type: 'square', lp: 700 }); },
  count(b, t, k = 0) { tone(b, t, k ? 1320 : 660, k ? 0.6 : 0.15, { vol: 0.12, type: 'triangle' }); if (k) bell(b, t, 86, 0.08, 1); },
  start(b, t) { hiss(b, t, 1.2, { f: 200, to: 3000, vol: 0.12, attack: 0.6, q: 1.5 }); [50, 57, 62, 69].forEach((n, i) => bell(b, t + 0.5 + i * 0.07, n + 12, 0.06, 1.8, { echo: true })); },
  feed(b, t) { tone(b, t, 70, 1.2, { to: 35, vol: 0.4, attack: 0.1 }); tone(b, t, 140, 1.0, { to: 70, vol: 0.08, type: 'sawtooth', lp: 400, attack: 0.2 }); },
  warn(b, t) { tone(b, t, 880, 0.12, { vol: 0.05, type: 'square', lp: 2000 }); },
  tally(b, t, k = 0) { tone(b, t, 800 + Math.min(k, 30) * 25, 0.04, { vol: 0.04, type: 'triangle' }); },
};

// ---------------------------------------------------------------- music
// Slow, wide and unhurried: pads, a sub drone, sparse electric piano and,
// as intensity rises, a pulse and soft percussion.
const SONGS = {
  amber: { bpm: 84, root: 50, chords: [[0, 7, 11, 14, 16], [-3, 4, 7, 11, 14], [-7, 0, 4, 7, 11], [-5, 2, 7, 9, 14]], lead: [12, 14, 16, 19, 21, 24, 26, 28] },
  violet: { bpm: 76, root: 52, chords: [[0, 7, 10, 14, 15], [-4, 3, 7, 10, 14], [3, 10, 14, 15, 19], [-2, 5, 9, 12, 14]], lead: [12, 14, 15, 19, 22, 24, 26, 27] },
  crimson: { bpm: 92, root: 48, chords: [[0, 7, 10, 14, 15], [-4, 3, 7, 12, 14], [-2, 5, 9, 12, 17], [-5, 2, 7, 11, 14]], lead: [12, 15, 17, 19, 22, 24, 27] },
};

export class Score {
  constructor(bus, theme = 'amber') {
    this.bus = bus; this.setTheme(theme); this.stepN = 0; this.next = 0; this.intensity = 0.3; this.seed = 99;
  }
  setTheme(theme) { this.song = SONGS[theme] || SONGS.amber; this.theme = theme; }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  get spb() { return 60 / this.song.bpm / 2; } // eighths
  // schedule everything up to `until`
  fill(until) {
    const now = this.bus.ctx.currentTime;
    if (this.next < now - 0.2) this.next = now + 0.05;
    while (this.next < until) { this.play(this.stepN++, this.next); this.next += this.spb; }
  }
  play(n, t) {
    const b = this.bus, S = this.song, dest = b.music, e = this.spb;
    const bar = Math.floor(n / 16), s = n % 16, I = this.intensity;
    const ch = S.chords[bar % 4];
    if (s === 0) {
      const len = e * 16;
      ch.forEach((iv, i) => {
        for (const dt of [-7, 7]) tone(b, t, midi(S.root + iv + 12), len * 1.25, { dest, type: 'sawtooth', detune: dt, vol: 0.016, attack: len * 0.35, hold: len * 0.4, lp: 500 + I * 900, lpTo: 350, pan: (i / 4 - 0.5) * 1.2 });
      });
      tone(b, t, midi(S.root + ch[0] - 12), len * 1.1, { dest, vol: 0.09, attack: 0.4, hold: len * 0.5 });
      tone(b, t, midi(S.root + ch[0]), len, { dest, vol: 0.05, attack: 0.8, type: 'triangle', hold: len * 0.3 });
    }
    // electric piano arpeggio
    const pattern = [0, 3, 6, 10, 12];
    if (pattern.includes(s) && this.rnd() < 0.55 + I * 0.4) {
      const iv = ch[Math.floor(this.rnd() * ch.length)];
      const f = midi(S.root + iv + 24);
      const pan = this.rnd() - 0.5;
      tone(b, t, f, 1.6, { dest, vol: 0.065, attack: 0.005, pan, echo: true });
      tone(b, t, f * 2, 0.4, { dest, vol: 0.012, pan });
    }
    if ((s === 4 || s === 11 || s === 14) && bar % 2 === 1 && this.rnd() < 0.6) {
      const f = midi(S.root + S.lead[Math.floor(this.rnd() * S.lead.length)] + 12);
      tone(b, t, f, 2.2, { dest, vol: 0.035, attack: 0.01, echo: true, pan: this.rnd() - 0.5 });
      tone(b, t, f * 3, 0.3, { dest, vol: 0.006 });
    }
    if (I > 0.45) {
      const k = Math.min(1, (I - 0.45) / 0.4);
      tone(b, t, midi(S.root + ch[s % 2 ? 1 : 0]), e * 0.9, { dest, type: 'sawtooth', vol: 0.035 * k, lp: 300 + k * 500, lpTo: 120 });
      if (s % 4 === 2) hiss(b, t, 0.05, { dest, type: 'highpass', f: 7000, vol: 0.03 * k });
      if (s === 0 || s === 8 || (s === 11 && I > 0.7)) tone(b, t, 110, 0.3, { dest, to: 42, glide: 0.12, vol: 0.22 * k });
      if (I > 0.7 && (s === 4 || s === 12)) hiss(b, t, 0.18, { dest, f: 1800, vol: 0.07 * k, q: 0.7 });
    }
  }
}
