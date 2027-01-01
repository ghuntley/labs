// Instruments and sound effects for any BaseAudioContext (live or offline).
export const mtof = m => 440 * 2 ** ((m - 69) / 12);

export function kit(ctx, out) {
  const len = ctx.sampleRate * 2;
  const noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noise.getChannelData(0);
  let s = 12345;
  for (let i = 0; i < len; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = s / 0x3fffffff - 1; }

  // Small generated room for glue.
  const verb = ctx.createConvolver();
  const ir = ctx.createBuffer(2, ctx.sampleRate * 1.6, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const ch = ir.getChannelData(c); for (let i = 0; i < ch.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; ch[i] = (s / 0x3fffffff - 1) * (1 - i / ch.length) ** 3; } }
  verb.buffer = ir;
  const send = ctx.createGain(); send.gain.value = 0.22;
  send.connect(verb); verb.connect(out);

  const dest = (node, o) => {
    let n = node;
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; n.connect(p); n = p; }
    n.connect(o.to ?? out);
    if (o.wet) { const w = ctx.createGain(); w.gain.value = o.wet; n.connect(w); w.connect(send); }
  };
  const env = (g, t, a, peak, dur) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
  };

  function tone(t, f, dur, o = {}) {
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide ?? dur));
    if (o.detune) osc.detune.value = o.detune;
    const a = o.a ?? 0.004;
    if (o.hold) {
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.v ?? 0.2, t + a);
      g.gain.setValueAtTime(o.v ?? 0.2, t + Math.max(a, dur - (o.r ?? 0.05))); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    } else env(g, t, a, o.v ?? 0.2, dur);
    let n = osc;
    if (o.lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(o.lp, t); if (o.lp2) fl.frequency.exponentialRampToValueAtTime(o.lp2, t + dur); fl.Q.value = o.q ?? 1; n.connect(fl); n = fl; }
    n.connect(g); dest(g, o);
    osc.start(t); osc.stop(t + a + dur + 0.05);
  }
  function hiss(t, dur, o = {}) {
    const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; src.loop = true;
    fl.type = o.type ?? 'bandpass'; fl.frequency.setValueAtTime(o.f ?? 2000, t); fl.Q.value = o.q ?? 1;
    if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    const a = o.a ?? 0.003;
    if (o.swell) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.v ?? 0.2, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.03); }
    else env(g, t, a, o.v ?? 0.2, dur);
    src.connect(fl); fl.connect(g); dest(g, o);
    src.start(t, (t * 7.31) % 1.5); src.stop(t + a + dur + 0.08);
  }

  const I = {
    tone, hiss,
    kick(t, v = 0.8, o = {}) { tone(t, 150, 0.28, { f2: 42, glide: 0.12, v, ...o }); hiss(t, 0.012, { f: 3000, v: v * 0.15, ...o }); },
    snare(t, v = 0.35, o = {}) { hiss(t, 0.16, { f: 1900, q: 0.7, v, ...o }); tone(t, 210, 0.08, { f2: 160, type: 'triangle', v: v * 0.7, ...o }); },
    clap(t, v = 0.3, o = {}) { for (let i = 0; i < 3; i++) hiss(t + i * 0.011, i === 2 ? 0.14 : 0.02, { f: 1300, q: 1.2, v, ...o }); },
    hat(t, v = 0.1, open = false, o = {}) { hiss(t, open ? 0.22 : 0.035, { type: 'highpass', f: 7500, v, ...o }); },
    rim(t, v = 0.15, o = {}) { tone(t, 820, 0.03, { type: 'triangle', v, ...o }); tone(t, 1650, 0.015, { v: v * 0.5, ...o }); },
    crash(t, v = 0.2, o = {}) { hiss(t, 1.6, { type: 'highpass', f: 4500, v, wet: 0.5, ...o }); },
    bass(t, m, dur, v = 0.3, o = {}) {
      tone(t, mtof(m), dur, { type: 'triangle', v, a: 0.006, ...o });
      tone(t, mtof(m), dur * 0.7, { type: 'sawtooth', v: v * 0.28, lp: 900, lp2: 160, ...o });
    },
    sub(t, m, dur, v = 0.3, o = {}) { tone(t, mtof(m), dur, { type: 'sawtooth', v: v * 0.5, lp: 500, hold: true, a: 0.01, ...o }); tone(t, mtof(m), dur, { v, hold: true, a: 0.01, ...o }); },
    // electric piano
    keys(t, m, dur, v = 0.1, o = {}) {
      const f = mtof(m);
      tone(t, f, dur, { v, a: 0.005, wet: 0.4, ...o });
      tone(t, f * 2, dur * 0.4, { v: v * 0.3, ...o });
      tone(t, f * 7.02, 0.05, { v: v * 0.08, ...o });
    },
    // marimba-ish pluck
    pluck(t, m, v = 0.16, o = {}) {
      const f = mtof(m);
      tone(t, f, 0.32, { v, a: 0.002, wet: 0.35, ...o });
      tone(t, f * 4, 0.05, { v: v * 0.25, a: 0.001, ...o });
      tone(t, f * 2, 0.12, { type: 'triangle', v: v * 0.3, ...o });
    },
    bell(t, m, v = 0.1, dur = 0.9, o = {}) {
      const f = mtof(m);
      tone(t, f, dur, { v, wet: 0.6, ...o }); tone(t, f * 2.76, dur * 0.5, { v: v * 0.3, ...o }); tone(t, f * 5.4, dur * 0.2, { v: v * 0.12, ...o });
    },
    brass(t, m, dur, v = 0.08, o = {}) {
      for (const dt of [-8, 8]) tone(t, mtof(m), dur, { type: 'sawtooth', v, detune: dt, lp: 3200, lp2: 700, a: 0.015, hold: dur > 0.25, r: 0.08, wet: 0.4, ...o });
    },
    pad(t, m, dur, v = 0.04, o = {}) {
      for (const dt of [-10, 10]) tone(t, mtof(m), dur, { type: 'sawtooth', v, detune: dt, lp: 1100, a: Math.min(0.4, dur / 3), hold: true, r: Math.min(0.5, dur / 3), wet: 0.6, pan: dt / 20, ...o });
    },
    lead(t, m, dur, v = 0.07, o = {}) { tone(t, mtof(m), dur, { type: 'square', v, lp: 2600, lp2: 900, a: 0.008, wet: 0.5, ...o }); },
  };
  I.ctx = ctx; I.out = out;
  return I;
}
const TRIM = { lapse: 2, deal: 3, botdeal: 2.6, clip: 2.2, gold: 1.6, lookup: 2.6, pass: 2.4, refuse: 2.4, click: 1.6, back: 1.6, warn: 3,
  strike: 2, streak: 3, lose: 1.8, wind: 2.4, bosshit: 2, alarm: 2.4, assist: 2, intro: 2, zone: 1.5, heal: 1.4, boom: 0.7, block: 1.4, shred: 1.2, file: 1.1 };

// ───────── Songs. 16 steps a bar. Chords as [root, ...voicing].
const SONGS = {
  // Lobby bossa in F.
  menu: { bpm: 96, swing: 0.08, chords: [[41, 57, 60, 64, 67], [38, 57, 60, 62, 65], [43, 58, 62, 65, 69], [36, 58, 60, 64, 67]],
    mel: [[0, 76, 3], [3, 79, 2], [6, 81, 4], [12, 79, 2], [16, 77, 3], [19, 76, 2], [22, 74, 6], [32, 74, 3], [35, 77, 2], [38, 81, 3], [42, 79, 4], [48, 76, 6], [56, 72, 4]] },
  // Brisk office swing in C.
  day: { bpm: 112, swing: 0.1, chords: [[36, 55, 59, 62, 64], [45, 55, 60, 64, 67], [38, 57, 60, 65, 69], [43, 53, 59, 62, 65]],
    mel: [[0, 72, 2], [3, 76, 2], [6, 79, 2], [8, 76, 1], [10, 74, 2], [14, 72, 1], [16, 76, 2], [19, 72, 2], [22, 69, 3], [28, 71, 1], [30, 72, 1],
      [32, 74, 2], [35, 77, 2], [38, 81, 2], [40, 79, 1], [42, 77, 2], [46, 74, 1], [48, 71, 2], [51, 74, 2], [54, 77, 2], [56, 79, 4]] },
  // Hustle in A minor / D dorian.
  rush: { bpm: 122, swing: 0.06, chords: [[45, 55, 60, 64, 67], [38, 54, 57, 60, 64], [41, 57, 60, 64, 65], [40, 56, 59, 62, 64]],
    mel: [[0, 81, 1], [2, 79, 1], [4, 76, 2], [7, 72, 1], [10, 74, 2], [12, 76, 2], [16, 78, 1], [18, 76, 1], [20, 74, 2], [23, 69, 2], [28, 72, 2],
      [32, 77, 2], [35, 76, 1], [36, 72, 2], [40, 69, 2], [43, 72, 2], [48, 71, 2], [50, 74, 2], [52, 76, 2], [56, 80, 3], [60, 83, 2]] },
  // Boss drive in E minor.
  boss: { bpm: 138, swing: 0, chords: [[40, 55, 59, 64, 67], [36, 55, 60, 64, 67], [45, 57, 60, 64, 69], [47, 54, 59, 63, 66]],
    mel: [[0, 76, 2], [3, 76, 1], [6, 79, 2], [8, 78, 2], [10, 76, 2], [12, 71, 3], [16, 72, 2], [19, 72, 1], [22, 76, 2], [24, 79, 4], [28, 76, 2],
      [32, 81, 2], [35, 79, 1], [38, 76, 2], [40, 72, 2], [44, 76, 2], [48, 75, 3], [51, 78, 3], [54, 83, 4], [60, 78, 2]] },
};
export const songStep = name => 60 / SONGS[name].bpm / 4;

// Schedule one sixteenth. level 0..3 adds layers.
export function playStep(I, name, i, t, level, to) {
  const S = SONGS[name], st = songStep(name);
  const bar = Math.floor(i / 16), s = i % 16, ch = S.chords[bar % 4], root = ch[0];
  const loop = Math.floor(bar / 4);
  if (s % 2) t += st * S.swing * 2;
  const o = { to };
  const mel = S.mel.find(n => n[0] === i % 64);

  if (name === 'menu') {
    if (s === 0 || s === 6 || s === 8 || s === 14) I.bass(t, s < 8 ? root : root + 7, st * 3, 0.26, o);
    if ([0, 3, 6, 10, 12].includes(s)) ch.slice(1).forEach((m, k) => I.keys(t + k * 0.008, m, st * 4, 0.045, { to, pan: -0.3 + k * 0.2 }));
    if ([0, 3, 6, 10, 13].includes(s)) I.rim(t, 0.07, { to, pan: 0.3 });
    if (s % 2 === 0) I.hat(t, s % 4 ? 0.05 : 0.03, false, { to, pan: -0.2 });
    if (s === 0 || s === 8) I.kick(t, 0.35, o);
    if (mel && loop % 2 === 1) I.pluck(t, mel[1], 0.13, { to, pan: 0.15 });
    if (mel && loop % 4 === 2 && s % 4 === 0) I.bell(t, mel[1] + 12, 0.03, 1, o);
    return;
  }
  if (name === 'boss') {
    if (s % 4 === 0) I.kick(t, 0.75, o);
    if (s === 4 || s === 12) { I.snare(t, 0.32, o); I.clap(t, 0.15, o); }
    if (bar % 4 === 3 && s >= 13) I.snare(t, 0.2 + (s - 13) * 0.05, o);
    I.hat(t, s % 2 ? 0.05 : 0.08, s % 4 === 2, { to, pan: 0.25 });
    if (s % 2 === 0) I.bass(t, root + (s % 4 === 2 ? 12 : 0), st * 1.8, 0.3, o);
    if (s === 0) ch.slice(1).forEach(m => I.pad(t, m, st * 16, 0.022, o));
    if ([0, 3, 6].includes(s) || (level > 1 && s === 10)) ch.slice(2).forEach(m => I.brass(t, m, st * 1.6, 0.025, o));
    const arp = ch[1 + [0, 1, 2, 3, 2, 1, 3, 2][s % 8]] + 12;
    if (level >= 1) I.lead(t, arp, st * 0.9, 0.018, { to, pan: s % 2 ? 0.5 : -0.5 });
    if (mel && (level >= 2 || loop % 2)) I.brass(t, mel[1], st * mel[2], 0.04, o);
    if (s === 0 && bar % 4 === 0) I.crash(t, 0.1, o);
    return;
  }
  // day & rush: layered
  const walk = { 0: 0, 3: 0, 6: 7, 8: 12, 10: 7, 12: 10, 14: 7 };
  const rushWalk = { 0: 0, 3: 12, 4: 0, 7: 7, 8: 0, 10: 12, 11: 10, 14: 7 };
  const W = name === 'rush' ? rushWalk : walk;
  if (W[s] !== undefined && (level > 0 || s % 8 === 0 || s === 6)) I.bass(t, root + (W[s] === 10 && name === 'day' ? 9 : W[s]), st * 2.2, 0.28, o);
  if (s === 0 || s === 8 || (level > 0 && s === 10) || (name === 'rush' && s % 4 === 0 && level > 0)) I.kick(t, 0.55, o);
  if (s === 4 || s === 12) level > 0 ? (I.snare(t, 0.2, o), I.clap(t, 0.12, o)) : I.rim(t, 0.12, o);
  if (s % 2 === 0 || level > 1) I.hat(t, s % 4 === 2 ? 0.07 : 0.035, level > 1 && s % 4 === 2, { to, pan: -0.25 });
  if ([2, 7, 10].includes(s) || (s === 0 && level === 0)) ch.slice(1).forEach((m, k) => I.keys(t + k * 0.006, m, st * 3, 0.04, { to, pan: -0.35 + k * 0.22 }));
  if (mel && (loop % 2 === 0 || level > 1)) I.pluck(t, mel[1], 0.12, { to, pan: 0.2 });
  if (loop % 2 === 1 && level <= 1 && s % 4 === 2) I.pluck(t, ch[1 + (s >> 2) % 4] + 12, 0.06, { to, pan: 0.4 });
  if (level > 1) {
    if (s === 0) ch.slice(1).forEach(m => I.pad(t, m, st * 16, 0.016, o));
    if (s === 14 && bar % 2) ch.slice(2).forEach(m => I.brass(t, m + 12, st * 1.5, 0.018, o));
  }
  if (level > 2) {
    I.bell(t, ch[1 + s % 4] + 24 - (s % 8 > 3 ? 12 : 0), 0.022, 0.25, { to, pan: Math.sin(s) * 0.6 });
    if (s === 0 && bar % 2 === 0) I.crash(t, 0.07, o);
  }
}

// ───────── Effects. `n` is a variation or streak parameter.
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 17];
export function sfx(I, name, t, n = 0, r = Math.random, to) {
  if (TRIM[name]) { const gn = I.ctx.createGain(); gn.gain.value = TRIM[name]; gn.connect(to ?? I.out); to = gn; }
  const o = { to }, j = 1 + (r() - 0.5) * 0.12;
  const up = PENTA[Math.min(PENTA.length - 1, Math.max(0, n))];
  switch (name) {
    case 'shred':
      I.tone(t, 180 * j, 0.12, { f2: 60, v: 0.5, ...o });
      I.hiss(t, 0.05, { f: 2500 * j, v: 0.35, ...o });
      for (let i = 0; i < 9; i++) I.hiss(t + 0.16 + i * 0.028, 0.03, { f: (1800 + r() * 2500) * j, q: 2, v: 0.22 * (1 - i / 11), pan: -0.4, ...o });
      I.tone(t + 0.16, 95 * j, 0.28, { type: 'sawtooth', v: 0.12, lp: 700, f2: 70, pan: -0.4, ...o });
      I.pluck(t + 0.02, 72 + up, 0.16, o); I.pluck(t + 0.08, 79 + up, 0.12, o);
      break;
    case 'file':
      I.tone(t, 140 * j, 0.14, { f2: 55, v: 0.55, ...o });
      I.hiss(t, 0.06, { f: 1200 * j, v: 0.4, type: 'lowpass', ...o });
      I.bell(t + 0.03, 79 + up, 0.09, 0.5, o); I.bell(t + 0.1, 84 + up, 0.09, 0.7, o);
      I.hiss(t + 0.12, 0.2, { f: 800, f2: 3000, v: 0.08, pan: 0.4, a: 0.08, ...o });
      break;
    case 'wrong':
      I.tone(t, 220, 0.22, { type: 'square', f2: 150, v: 0.12, lp: 1200, ...o });
      I.tone(t + 0.16, 165, 0.4, { type: 'square', f2: 98, v: 0.12, lp: 900, ...o });
      I.tone(t, 110, 0.3, { f2: 40, v: 0.6, ...o });
      break;
    case 'block': I.bell(t, 88, 0.1, 0.5, o); I.tone(t, 400, 0.2, { f2: 1200, v: 0.15, ...o }); I.hiss(t, 0.2, { f: 5000, v: 0.1, ...o }); break;
    case 'lapse': I.tone(t, 500, 0.25, { f2: 250, type: 'triangle', v: 0.15, ...o }); break;
    case 'deal': I.hiss(t, 0.16, { f: 600 * j, f2: 2400 * j, v: 0.09, a: 0.06, q: 1.5, ...o }); I.tone(t + 0.1, 660 * j, 0.06, { v: 0.05, ...o }); break;
    case 'botdeal': for (let i = 0; i < 4; i++) I.tone(t + i * 0.045, 500 + r() * 700, 0.04, { type: 'square', v: 0.035, lp: 2500, ...o }); I.hiss(t, 0.14, { f: 900, f2: 3000, v: 0.06, a: 0.05, ...o }); break;
    case 'clip': I.tone(t, 880, 0.08, { v: 0.08, ...o }); I.tone(t + 0.07, 1320, 0.12, { v: 0.08, ...o }); break;
    case 'gold': [84, 88, 91, 96].forEach((m, i) => I.bell(t + i * 0.05, m, 0.06, 0.6, o)); break;
    case 'lookup': I.hiss(t, 0.12, { f: 3000, f2: 1200, v: 0.15, a: 0.03, ...o }); I.hiss(t + 0.09, 0.1, { f: 2500, f2: 1500, v: 0.12, ...o }); I.bell(t + 0.14, 91, 0.07, 0.6, o); break;
    case 'pass': I.hiss(t, 0.35, { f: 400, f2: 4000, v: 0.18, a: 0.12, q: 2, ...o }); I.pluck(t + 0.2, 84, 0.1, o); break;
    case 'refuse': I.tone(t, 150, 0.07, { type: 'square', v: 0.06, lp: 600, ...o }); I.tone(t + 0.08, 140, 0.07, { type: 'square', v: 0.05, lp: 600, ...o }); break;
    case 'click': I.tone(t, 520 * j, 0.05, { f2: 780, type: 'triangle', v: 0.14, ...o }); break;
    case 'back': I.tone(t, 600, 0.06, { f2: 380, type: 'triangle', v: 0.12, ...o }); break;
    case 'tick': I.rim(t, 0.12, o); break;
    case 'warn': I.tone(t, 1046, 0.08, { type: 'square', v: 0.04, lp: 3000, ...o }); I.tone(t + 0.12, 1046, 0.08, { type: 'square', v: 0.04, lp: 3000, ...o }); break;
    case 'coin': I.tone(t, 1568 * j, 0.08, { v: 0.025, ...o }); break;
    case 'heal': [72, 76, 79, 84].forEach((m, i) => I.pluck(t + i * 0.06, m, 0.12, o)); break;
    case 'strike': I.hiss(t, 0.12, { f: 3500 * j, f2: 1500, v: 0.2, q: 3, ...o }); I.tone(t, 300, 0.06, { f2: 200, v: 0.15, ...o }); break;
    case 'zone':
      I.hiss(t, 0.4, { f: 500, f2: 6000, v: 0.15, swell: true, ...o });
      [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => I.bell(t + 0.1 + i * 0.045, m + 12, 0.06, 0.6, o));
      [60, 64, 67, 72].forEach(m => I.brass(t + 0.4, m, 0.5, 0.04, o));
      break;
    case 'streak': [72, 76, 79, 84].forEach((m, i) => I.brass(t + i * 0.07, m, i === 3 ? 0.35 : 0.08, 0.045, o)); break;
    case 'clear':
      [[67, 0], [72, 0.12], [76, 0.24], [79, 0.36]].forEach(([m, d]) => I.brass(t + d, m, 0.12, 0.06, o));
      [60, 64, 67, 72, 76].forEach(m => I.brass(t + 0.5, m, 0.9, 0.035, o));
      I.crash(t + 0.5, 0.12, o); I.kick(t + 0.5, 0.6, o);
      [84, 88, 91, 96].forEach((m, i) => I.bell(t + 0.55 + i * 0.08, m, 0.05, 0.8, o));
      break;
    case 'stamp': I.tone(t, 120, 0.25, { f2: 40, v: 0.8, ...o }); I.hiss(t, 0.1, { f: 1500, type: 'lowpass', v: 0.5, ...o }); break;
    case 'lose': [[67, 0], [66, 0.25], [65, 0.5], [64, 0.75]].forEach(([m, d], i) => I.tone(t + d, mtof(m - 12), i === 3 ? 0.9 : 0.24, { type: 'sawtooth', v: 0.1, lp: 900, f2: i === 3 ? mtof(m - 14) : 0, hold: true, ...o })); break;
    case 'wind': I.tone(t, 200, 1.0, { f2: 900, type: 'sawtooth', v: 0.06, lp: 1500, a: 0.5, ...o }); I.hiss(t, 1.0, { f: 400, f2: 5000, v: 0.12, swell: true, ...o }); break;
    case 'zap': I.tone(t, 1400, 0.25, { f2: 100, type: 'sawtooth', v: 0.1, lp: 4000, ...o }); I.kick(t, 0.5, o); break;
    case 'bosshit': I.tone(t, 300, 0.2, { f2: 80, type: 'square', v: 0.08, lp: 2000, ...o }); I.hiss(t, 0.15, { f: 3000, v: 0.15, ...o }); break;
    case 'boom':
      I.tone(t, 120, 1.4, { f2: 28, v: 0.9, glide: 1, ...o }); I.hiss(t, 1.8, { type: 'lowpass', f: 5000, f2: 80, v: 0.6, wet: 0.6, ...o }); I.crash(t, 0.2, o);
      break;
    case 'alarm': for (let i = 0; i < 3; i++) { I.tone(t + i * 0.24, 660, 0.12, { type: 'square', v: 0.05, lp: 2000, hold: true, ...o }); I.tone(t + i * 0.24 + 0.12, 880, 0.12, { type: 'square', v: 0.05, lp: 2000, hold: true, ...o }); } break;
    case 'assist': I.bell(t, 84, 0.07, 0.5, o); I.bell(t + 0.08, 88, 0.07, 0.5, o); I.bell(t + 0.16, 91, 0.07, 0.7, o); break;
    case 'intro': I.hiss(t, 0.3, { f: 300, f2: 2000, v: 0.15, a: 0.15, ...o }); I.bell(t + 0.25, 84, 0.08, 0.8, o); I.bell(t + 0.25, 79, 0.06, 0.8, o); break;
    case 'perk': [72, 79, 84, 91].forEach((m, i) => I.pluck(t + i * 0.05, m, 0.14, o)); I.bell(t + 0.2, 96, 0.06, 1, o); break;
  }
}
