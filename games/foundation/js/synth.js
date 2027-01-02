// Sound effects built from oscillators and noise. Works on live and offline contexts.
// Everything tonal sits in D minor, the key of the score.
export const SCALE = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19];
export const hz = (semi, base = 293.66) => base * 2 ** (semi / 12);

const noises = new WeakMap();
function noise(ctx) {
  let b = noises.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = b.getChannelData(0); let s = 7;
    for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823 - 1; }
    noises.set(ctx, b);
  }
  return b;
}
function env(ctx, out, t, a, d, g) {
  const n = ctx.createGain(); n.gain.setValueAtTime(0.0001, t); n.gain.linearRampToValueAtTime(g, t + a); n.gain.exponentialRampToValueAtTime(0.0001, t + a + d); n.connect(out); return n;
}
function tone(ctx, out, t, f, d, g = 0.2, { type = 'sine', a = 0.004, to = 0 } = {}) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + d);
  o.connect(env(ctx, out, t, a, d, g)); o.start(t); o.stop(t + a + d + 0.05);
}
function bell(ctx, out, t, f, d = 1, g = 0.12) { tone(ctx, out, t, f, d, g); tone(ctx, out, t, f * 2.01, d * 0.6, g * 0.4); tone(ctx, out, t, f * 3.02, d * 0.3, g * 0.18); }
function hiss(ctx, out, t, d, g, f0, f1 = f0, { type = 'bandpass', q = 1, a = 0.01 } = {}) {
  const s = ctx.createBufferSource(); s.buffer = noise(ctx); s.loop = true;
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + a + d);
  s.connect(fl); fl.connect(env(ctx, out, t, a, d, g)); s.start(t, (t * 0.37) % 1.5); s.stop(t + a + d + 0.05);
}
function pad(ctx, out, t, fs, d, g = 0.06, a = 0.15) {
  const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(400, t); fl.frequency.linearRampToValueAtTime(2200, t + a + d * 0.3); fl.frequency.linearRampToValueAtTime(300, t + a + d);
  fl.connect(env(ctx, out, t, a, d, g));
  for (const f of fs) for (const dt of [-6, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; o.connect(fl); o.start(t); o.stop(t + a + d + 0.05); }
}
const boom = (c, o, t, g = 0.5, d = 1.2) => { tone(c, o, t, 110, d, g, { to: 32 }); hiss(c, o, t, d * 0.8, g * 0.6, 900, 80, { type: 'lowpass' }); };

// name: (ctx, out, t, k) where k is a pitch multiplier or streak step
export const SFX = {
  ui: (c, o, t, k) => { tone(c, o, t, 880 * k, 0.06, 0.07, { type: 'triangle' }); hiss(c, o, t, 0.03, 0.05, 4000); },
  back: (c, o, t, k) => tone(c, o, t, 660 * k, 0.09, 0.07, { type: 'triangle', to: 440 * k }),
  hover: (c, o, t, k) => tone(c, o, t, 1760 * k, 0.03, 0.015),
  select: (c, o, t, k) => { tone(c, o, t, hz(12) * k, 0.25, 0.08); tone(c, o, t + 0.04, hz(19) * k, 0.3, 0.05); },
  refuse: (c, o, t) => { tone(c, o, t, 150, 0.09, 0.12, { type: 'square', to: 120 }); tone(c, o, t + 0.1, 130, 0.12, 0.1, { type: 'triangle', to: 100 }); },
  page: (c, o, t, k) => { hiss(c, o, t, 0.16, 0.09, 1800 * k, 4200 * k, { a: 0.04, q: 0.8 }); tone(c, o, t, hz(0) * k, 0.2, 0.04); },
  detail: (c, o, t, k) => bell(c, o, t, hz(12 + SCALE[Math.min(SCALE.length - 1, Math.round(k) % 12)]), 0.9, 0.07),
  good: (c, o, t) => { [0, 7, 12, 16].forEach((s, i) => bell(c, o, t + i * 0.07, hz(s), 1.1, 0.08)); },
  fair: (c, o, t) => { [0, 7].forEach((s, i) => bell(c, o, t + i * 0.08, hz(s), 0.8, 0.08)); },
  poor: (c, o, t) => { tone(c, o, t, hz(-5), 0.6, 0.1, { type: 'triangle' }); tone(c, o, t + 0.12, hz(-6), 0.8, 0.1, { type: 'triangle', to: hz(-8) }); },
  enlighten: (c, o, t, k) => { [0, 7, 12, 14, 19].forEach((s, i) => bell(c, o, t + i * 0.06, hz(s) * k, 1.4, 0.06)); pad(c, o, t, [hz(-12), hz(-5), hz(0)], 1.2, 0.04); },
  trade: (c, o, t, k) => { for (let i = 0; i < 5; i++) { tone(c, o, t + i * 0.055, 2100 * k + (i % 2) * 500, 0.18, 0.05, { type: 'triangle' }); tone(c, o, t + i * 0.055, 3150 * k, 0.1, 0.025); } bell(c, o, t + 0.25, hz(7), 0.9, 0.07); },
  fortify: (c, o, t) => { boom(c, o, t, 0.35, 0.6); tone(c, o, t, 220, 0.7, 0.08, { type: 'sawtooth', to: 330, a: 0.05 }); bell(c, o, t + 0.05, hz(-12), 1, 0.1); },
  subvert: (c, o, t) => { hiss(c, o, t, 0.7, 0.14, 2500, 600, { q: 4, a: 0.1 }); tone(c, o, t, hz(1), 0.8, 0.06, { type: 'triangle', to: hz(-1) }); tone(c, o, t + 0.1, hz(6), 0.7, 0.05, { to: hz(5) }); },
  embargo: (c, o, t) => { boom(c, o, t, 0.4, 0.9); pad(c, o, t, [hz(-24), hz(-17), hz(-11)], 1.3, 0.07, 0.03); tone(c, o, t, 600, 0.6, 0.05, { type: 'sawtooth', to: 90 }); },
  concord: (c, o, t) => { [12, 16, 19, 24].forEach((s, i) => bell(c, o, t + 0.15 + i * 0.05, hz(s), 1.2, 0.05)); },
  join: (c, o, t, k) => { bell(c, o, t, hz(7) * k, 1.2, 0.05); bell(c, o, t + 0.1, hz(12) * k, 1.4, 0.05); },
  war: (c, o, t) => { boom(c, o, t, 0.22, 0.8); tone(c, o, t, hz(-17), 0.9, 0.05, { type: 'sawtooth', a: 0.1 }); },
  revolt: (c, o, t) => { tone(c, o, t, hz(-12), 0.5, 0.06, { type: 'triangle' }); tone(c, o, t + 0.15, hz(-9), 0.7, 0.06, { type: 'triangle' }); },
  crisis: (c, o, t) => { boom(c, o, t, 0.6, 2); pad(c, o, t, [hz(-24), hz(-17), hz(-12), hz(-9)], 2.6, 0.09, 0.05); bell(c, o, t, hz(-12), 3, 0.14); bell(c, o, t + 0.5, hz(-11), 2.4, 0.08); },
  fall: (c, o, t) => { boom(c, o, t, 0.6, 2.6); pad(c, o, t, [hz(-24), hz(-21), hz(-18)], 3, 0.08, 0.3); hiss(c, o, t, 2.5, 0.12, 3000, 100, { a: 0.2 }); },
  triumph: (c, o, t) => { boom(c, o, t, 0.4, 1.5); pad(c, o, t, [hz(-12), hz(-5), hz(0), hz(4), hz(7)], 3, 0.08, 0.2); [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => bell(c, o, t + i * 0.09, hz(s), 2, 0.06)); },
  radiant: (c, o, t) => { hiss(c, o, t, 0.9, 0.1, 300, 5000, { a: 0.25, q: 2 }); for (let i = 0; i < 9; i++) tone(c, o, t + i * 0.05, hz(SCALE[i] + 12), 0.5, 0.03); pad(c, o, t, [hz(-12), hz(-5), hz(2)], 1.4, 0.04, 0.3); },
  warp: (c, o, t) => { hiss(c, o, t, 0.7, 0.16, 200, 3500, { a: 0.3, q: 1.5 }); tone(c, o, t, 80, 0.8, 0.15, { to: 400, a: 0.2 }); boom(c, o, t + 0.35, 0.25, 0.8); },
  swoosh: (c, o, t, k) => hiss(c, o, t, 0.35, 0.08, 500 * k, 2000 * k, { a: 0.12 }),
  tick: (c, o, t, k) => tone(c, o, t, 1200 * k, 0.025, 0.04, { type: 'triangle' }),
  ping: (c, o, t) => { bell(c, o, t, hz(19), 0.8, 0.07); bell(c, o, t + 0.14, hz(19), 0.8, 0.05); },
  power: (c, o, t) => { tone(c, o, t, 400, 1.6, 0.1, { type: 'sawtooth', to: 30 }); boom(c, o, t + 0.1, 0.35, 1); },
  undo: (c, o, t) => { tone(c, o, t, hz(12), 0.3, 0.07, { to: hz(0) }); hiss(c, o, t, 0.25, 0.06, 3000, 500); },
};
export const LENGTH = { crisis: 3.2, fall: 3.5, triumph: 3.5, radiant: 2, power: 2, warp: 1.6, embargo: 1.6, enlighten: 1.8 };

// A dark hall for the effects to ring in.
export function reverb(ctx, sec = 2.4) {
  const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate); let s = 11;
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 1073741823 - 1) * (1 - i / n) ** 3; } }
  const cv = ctx.createConvolver(); cv.buffer = b; return cv;
}
