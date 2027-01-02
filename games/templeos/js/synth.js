// Sound synthesis shared by live play and offline rendering for the trailer.
import { ona2freq, harmony } from '../core/music.js';
import { T } from '../core/tuning.js';

export function makeBus(ctx, out) {
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(out);
  const master = ctx.createGain(); master.gain.value = .9; master.connect(comp);
  const sfx = ctx.createGain(), music = ctx.createGain(), duck = ctx.createGain(), amb = ctx.createGain();
  sfx.gain.value = .7; music.gain.value = .55; amb.gain.value = .5; sfx.connect(master); music.connect(duck); duck.connect(master); amb.connect(master);
  // a stone hall
  const len = ctx.sampleRate * 2.6 | 0, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { lp += (rnd() - lp) * .35; d[i] = lp * (1 - i / len) ** 3; } }
  const verb = ctx.createConvolver(); verb.buffer = ir; const send = ctx.createGain(); send.gain.value = .5; send.connect(verb); verb.connect(master);
  const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = rnd();
  return { ctx, master, sfx, music, duck, amb, send, nb, ir, voices: 0 };
}

/** A hall of its own for voices, so that its tail follows the voice volume. */
export function hall(B, dest) {
  if (!B.hall) { B.hall = B.ctx.createConvolver(); B.hall.buffer = B.ir; B.hall.connect(dest); }
  return B.hall;
}

/** Spans [from, to] in seconds where a vocal recording is sounding. `lead` is the silence before the first beat. */
export function sungSpans(d, sr, lead = 0) {
  const hop = Math.floor(sr / 20), e = []; let top = 0;
  for (let i = 0; i + hop <= d.length; i += hop) { let s = 0; for (let k = 0; k < hop; k += 8) s += d[i + k] * d[i + k]; s = Math.sqrt(s / (hop / 8)); e.push(s); if (s > top) top = s; }
  const out = [];
  e.forEach((v, i) => {
    if (v < top * .08 || !top) return; const t = i / 20 - lead, l = out[out.length - 1];
    if (l && t - l[1] < .5) l[1] = t + .05; else out.push([t, t + .05]);
  });
  return out;
}

function env(g, t, a, peak, d, hold = 0) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); if (hold) g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d); }

/** One oscillator voice. */
function osc(B, dest, t, { type = 'sine', f = 440, f2 = 0, a = .005, d = .2, hold = 0, v = .2, lp = 0, lp2 = 0, q = 1, wet = 0, vib = 0, det = 0, pan = 0 }) {
  const c = B.ctx, o = c.createOscillator(), g = c.createGain(), end = t + a + hold + d + .02;
  o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det; if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(10, f2), t + a + hold + d);
  if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vib > 20 ? vib : 5.5; lg.gain.value = f * (vib > 20 ? .08 : .006 * vib); l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(end); }
  env(g, t, a, v, d, hold);
  let n = o;
  if (lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = q; fl.frequency.setValueAtTime(lp, t); if (lp2) fl.frequency.exponentialRampToValueAtTime(lp2, end); o.connect(fl); n = fl; }
  n.connect(g); route(B, g, dest, wet, pan); o.start(t); o.stop(end);
}
function route(B, g, dest, wet, pan) {
  let n = g; if (pan && B.ctx.createStereoPanner) { const p = B.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); n = p; }
  n.connect(dest); if (wet) { const w = B.ctx.createGain(); w.gain.value = wet; n.connect(w); w.connect(B.send); }
}
function noise(B, dest, t, { type = 'bandpass', f = 1000, f2 = 0, q = 1, a = .003, d = .2, hold = 0, v = .2, wet = 0, pan = 0 }) {
  const c = B.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(), end = t + a + hold + d + .02;
  s.buffer = B.nb; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, end);
  env(g, t, a, v, d, hold); s.connect(fl); fl.connect(g); route(B, g, dest, wet, pan); s.start(t, (t * 7.31) % 1.5); s.stop(end);
}

// ---------------------------------------------------------------- effects
const bell = (B, D, t, f, v = .15, d = 1.2) => { osc(B, D, t, { f, v, d, wet: .5 }); osc(B, D, t, { f: f * 2.76, v: v * .3, d: d * .5, wet: .5 }); osc(B, D, t, { f: f * 5.4, v: v * .1, d: d * .25 }); };
const pluck = (B, D, t, f, v = .15, d = .6) => { osc(B, D, t, { type: 'triangle', f, v, d, wet: .4 }); osc(B, D, t, { type: 'sawtooth', f, v: v * .3, d: d * .4, lp: f * 6, lp2: f }); };
const arp = (B, D, t, notes, gap, v, fn = pluck) => notes.forEach((n, i) => fn(B, D, t + i * gap, ona2freq(n), v));
const thud = (B, D, t, f = 120, v = .4, d = .25) => osc(B, D, t, { f, f2: f * .35, v, d });
const brass = (B, D, t, f, hold, v = .1) => { for (const det of [-7, 7]) osc(B, D, t, { type: 'sawtooth', f, a: .06, hold, d: .3, v, lp: 500, lp2: 1800, det, wet: .5 }); };

export const SFX = {
  click: (B, D, t, k, p) => { osc(B, D, t, { type: 'triangle', f: 900 * p, f2: 600, v: .12 * k, d: .04 }); noise(B, D, t, { f: 3000, v: .05 * k, d: .02 }); },
  tick: (B, D, t, k, p) => osc(B, D, t, { type: 'square', f: 1400 * p, v: .04 * k, d: .03, lp: 3000 }),
  key: (B, D, t, k, p) => noise(B, D, t, { f: 2200 * p, q: 2, v: .08 * k, d: .025 }),
  confirm: (B, D, t, k) => arp(B, D, t, [63, 70], .07, .14 * k),
  no: (B, D, t, k) => { osc(B, D, t, { type: 'square', f: 160, f2: 120, v: .08 * k, d: .14, lp: 900 }); },
  page: (B, D, t, k, p) => noise(B, D, t, { f: 1800 * p, f2: 4000, q: .8, a: .04, v: .1 * k, d: .14 }),
  open: (B, D, t, k) => { noise(B, D, t, { f: 300, f2: 1800, a: .15, v: .08 * k, d: .3, wet: .4 }); arp(B, D, t, [51, 58, 63], .06, .08 * k); },
  chime: (B, D, t, k) => arp(B, D, t, [63, 67, 70, 75], .08, .1 * k, bell),
  holy: (B, D, t, k) => { [51, 58, 63, 67, 70].forEach((n, i) => osc(B, D, t + i * .05, { type: 'sawtooth', f: ona2freq(n), a: .5, hold: .6, d: 1.6, v: .035 * k, lp: 900, wet: .9, vib: 1, pan: (i - 2) * .3 })); bell(B, D, t, 880, .06 * k, 2); },
  pick: (B, D, t, k, p, s = 0) => { const n = 67 + [0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, s)]; pluck(B, D, t, ona2freq(n), .14 * k, .35); pluck(B, D, t + .05, ona2freq(n + 7), .08 * k, .3); },
  coin: (B, D, t, k, p) => { bell(B, D, t, 1568 * p, .08 * k, .3); bell(B, D, t + .07, 2093 * p, .08 * k, .5); },
  win: (B, D, t, k) => { [51, 55, 58, 63].forEach((n, i) => brass(B, D, t + i * .11, ona2freq(n), i === 3 ? .7 : .08, .07 * k)); arp(B, D, t + .33, [75, 79, 82, 87], .07, .06 * k, bell); },
  lose: (B, D, t, k) => [58, 57, 55, 51].forEach((n, i) => osc(B, D, t + i * .18, { type: 'triangle', f: ona2freq(n), a: .02, hold: i === 3 ? .4 : .1, d: .4, v: .16 * k, wet: .5 })),
  seal: (B, D, t, k) => { bell(B, D, t, 523, .14 * k, 2.2); bell(B, D, t + .12, 784, .1 * k, 2); thud(B, D, t, 90, .3 * k, .5); },
  jump: (B, D, t, k, p) => noise(B, D, t, { f: 500 * p, f2: 1200, a: .03, v: .12 * k, d: .12 }),
  land: (B, D, t, k) => { thud(B, D, t, 110, .25 * k, .12); noise(B, D, t, { type: 'lowpass', f: 700, v: .15 * k, d: .1 }); },
  step: (B, D, t, k, p) => noise(B, D, t, { f: 700 * p, q: 1.2, v: .16 * k, d: .06, wet: .2 }),
  boom: (B, D, t, k, p) => { thud(B, D, t, 110 * p, .6 * k, .7); noise(B, D, t, { type: 'lowpass', f: 2500 * p, f2: 80, v: .6 * k, d: 1.3, wet: .4 }); noise(B, D, t, { f: 1200, v: .2 * k, d: .15 }); },
  crash: (B, D, t, k, p) => { thud(B, D, t, 140 * p, .5 * k, .3); noise(B, D, t, { f: 1500, f2: 400, v: .4 * k, d: .4 }); osc(B, D, t, { type: 'square', f: 230, f2: 90, v: .06 * k, d: .2, lp: 1500 }); },
  smash: (B, D, t, k, p) => { thud(B, D, t, 130 * p, .5 * k, .35); noise(B, D, t, { f: 900, f2: 200, v: .45 * k, d: .5, wet: .4 }); noise(B, D, t + .05, { f: 3500, v: .12 * k, d: .3 }); },
  hit: (B, D, t, k, p) => { thud(B, D, t, 180 * p, .3 * k, .12); noise(B, D, t, { f: 1800 * p, v: .2 * k, d: .07 }); },
  hurt: (B, D, t, k) => { osc(B, D, t, { type: 'sawtooth', f: 220, f2: 70, v: .2 * k, d: .3, lp: 1200 }); thud(B, D, t, 100, .4 * k, .25); },
  kill: (B, D, t, k, p) => { thud(B, D, t, 150 * p, .35 * k, .25); noise(B, D, t, { f: 2500, f2: 300, v: .2 * k, d: .3 }); osc(B, D, t, { type: 'triangle', f: 660, f2: 990, v: .07 * k, d: .12 }); },
  shoot: (B, D, t, k, p) => { noise(B, D, t, { f: 2500 * p, f2: 500, v: .3 * k, d: .12, wet: .2 }); thud(B, D, t, 160, .25 * k, .08); },
  brrt: (B, D, t, k, p) => { for (let i = 0; i < 5; i++) { noise(B, D, t + i * .025, { f: 900 * p, v: .22 * k, d: .03 }); osc(B, D, t + i * .025, { type: 'sawtooth', f: 75, v: .12 * k, d: .03, lp: 600 }); } },
  cannon: (B, D, t, k, p) => { thud(B, D, t, 130 * p, .6 * k, .5); noise(B, D, t, { type: 'lowpass', f: 3000, f2: 100, v: .5 * k, d: .8, wet: .5 }); },
  cannon2: (B, D, t, k, p) => { thud(B, D, t, 100 * p, .35 * k, .35); noise(B, D, t, { type: 'lowpass', f: 1200, f2: 100, v: .3 * k, d: .5, wet: .4 }); },
  laser: (B, D, t, k, p) => osc(B, D, t, { type: 'sawtooth', f: 1600 * p, f2: 200, v: .08 * k, d: .14, lp: 4000, wet: .2 }),
  laser2: (B, D, t, k, p) => osc(B, D, t, { type: 'square', f: 700 * p, f2: 150, v: .05 * k, d: .14, lp: 2000 }),
  zap: (B, D, t, k, p) => { osc(B, D, t, { type: 'sawtooth', f: 300 * p, f2: 1800, v: .06 * k, d: .15, lp: 3000 }); noise(B, D, t, { f: 5000, v: .06 * k, d: .1 }); },
  cast: (B, D, t, k, p) => { osc(B, D, t, { f: 500 * p, f2: 1800, v: .14 * k, d: .2, wet: .5 }); osc(B, D, t, { type: 'triangle', f: 1200 * p, f2: 400, v: .08 * k, d: .25, wet: .5 }); noise(B, D, t, { f: 4000, v: .08 * k, d: .15 }); },
  missile: (B, D, t, k) => noise(B, D, t, { f: 600, f2: 3000, q: .7, a: .05, v: .25 * k, d: .7, wet: .3 }),
  launch: (B, D, t, k) => { noise(B, D, t, { f: 300, f2: 1500, a: .2, v: .25 * k, d: .8 }); osc(B, D, t, { type: 'sawtooth', f: 80, f2: 160, a: .1, v: .08 * k, d: .8, lp: 600 }); },
  drop: (B, D, t, k) => osc(B, D, t, { f: 1400, f2: 400, a: .05, v: .06 * k, d: .8 }),
  alarm: (B, D, t, k) => { for (let i = 0; i < 3; i++) osc(B, D, t + i * .22, { type: 'square', f: i % 2 ? 660 : 880, v: .05 * k, hold: .12, d: .05, lp: 2500 }); },
  beep: (B, D, t, k) => osc(B, D, t, { type: 'square', f: 440, v: .07 * k, hold: .15, d: .05, lp: 2500 }),
  go: (B, D, t, k) => osc(B, D, t, { type: 'square', f: 880, v: .08 * k, hold: .4, d: .15, lp: 3000, wet: .3 }),
  horn: (B, D, t, k) => { brass(B, D, t, 196, .25, .09 * k); brass(B, D, t + .35, 294, .7, .09 * k); },
  groan: (B, D, t, k, p) => osc(B, D, t, { type: 'sawtooth', f: 110 * p, f2: 75, a: .15, hold: .2, d: .4, v: .12 * k, lp: 500, q: 5, vib: 3, wet: .4 }),
  growl: (B, D, t, k, p) => { osc(B, D, t, { type: 'sawtooth', f: 85 * p, f2: 60, a: .08, hold: .2, d: .3, v: .16 * k, lp: 600, vib: 28 }); noise(B, D, t, { f: 400, a: .08, v: .12 * k, d: .5 }); },
  swing: (B, D, t, k, p) => noise(B, D, t, { f: 600 * p, f2: 2200, q: 2, a: .06, v: .2 * k, d: .12 }),
  whoosh: (B, D, t, k, p) => noise(B, D, t, { f: 300 * p, f2: 1500, a: .12, v: .2 * k, d: .3 }),
  clash: (B, D, t, k, p) => { for (const m of [1, 1.47, 2.09, 2.56]) osc(B, D, t, { type: 'square', f: 820 * m * p, v: .025 * k, d: .25, lp: 6000, wet: .3 }); noise(B, D, t, { type: 'highpass', f: 3000, v: .12 * k, d: .08 }); },
  fire: (B, D, t, k) => { noise(B, D, t, { type: 'lowpass', f: 200, f2: 1500, a: .15, v: .35 * k, d: .8, wet: .3 }); for (let i = 0; i < 6; i++) noise(B, D, t + .1 + i * .09, { f: 3000, q: 3, v: .08 * k, d: .02 }); },
  splash: (B, D, t, k, p) => { noise(B, D, t, { f: 1200 * p, f2: 500, a: .02, v: .35 * k, d: .6, wet: .3 }); for (let i = 0; i < 4; i++) osc(B, D, t + .1 + i * .07, { f: 500 + i * 170, f2: 1200 + i * 200, v: .05 * k, d: .06 }); },
  spray: (B, D, t, k) => noise(B, D, t, { type: 'highpass', f: 2500, a: .03, hold: .1, v: .08 * k, d: .15 }),
  drip: (B, D, t, k, p) => osc(B, D, t, { f: 600 * p, f2: 1500 * p, v: .12 * k, d: .08, wet: .4 }),
  yeehaw: (B, D, t, k) => { osc(B, D, t, { f: 1200, f2: 2400, a: .03, v: .12 * k, d: .18 }); osc(B, D, t + .22, { f: 1300, f2: 2600, a: .03, hold: .1, v: .12 * k, d: .25, wet: .4 }); },
  moo: (B, D, t, k, p) => osc(B, D, t, { type: 'sawtooth', f: 130 * p, f2: 100, a: .15, hold: .4, d: .4, v: .12 * k, lp: 400, lp2: 700, q: 4, wet: .3 }),
  trumpet: (B, D, t, k) => { osc(B, D, t, { type: 'sawtooth', f: 300, f2: 620, a: .08, hold: .3, d: .4, v: .14 * k, lp: 2500, q: 3, vib: 4, wet: .4 }); osc(B, D, t, { type: 'square', f: 305, f2: 630, a: .1, hold: .3, d: .4, v: .05 * k, lp: 2000 }); },
  throw: (B, D, t, k, p) => noise(B, D, t, { f: 800 * p, f2: 1600, a: .04, v: .15 * k, d: .12 }),
  steal: (B, D, t, k) => { thud(B, D, t, 200, .25 * k, .1); osc(B, D, t, { type: 'triangle', f: 500, f2: 900, v: .1 * k, d: .15 }); },
  bounce: (B, D, t, k, p) => thud(B, D, t, 160 * p, .3 * k, .12),
  whistle: (B, D, t, k) => osc(B, D, t, { f: 2600, a: .02, hold: .4, d: .1, v: .08 * k, vib: 30 }),
  flap: (B, D, t, k, p) => noise(B, D, t, { type: 'lowpass', f: 900 * p, f2: 300, a: .03, v: .25 * k, d: .1 }),
  zing: (B, D, t, k, p) => { osc(B, D, t, { type: 'triangle', f: 180 * p, f2: 120, v: .25 * k, d: .25 }); noise(B, D, t, { f: 3000, f2: 1200, q: 3, v: .15 * k, d: .25 }); },
  thunk: (B, D, t, k, p) => { thud(B, D, t, 220 * p, .4 * k, .12); noise(B, D, t, { f: 1000, q: 2, v: .2 * k, d: .06 }); },
  gavel: (B, D, t, k) => { for (const o of [0, .2]) { thud(B, D, t + o, 300, .4 * k, .1); noise(B, D, t + o, { f: 1200, q: 3, v: .25 * k, d: .05, wet: .5 }); } },
  pop: (B, D, t, k, p) => { noise(B, D, t, { f: 1500 * p, v: .4 * k, d: .05 }); osc(B, D, t, { f: 400 * p, f2: 900, v: .15 * k, d: .06 }); },
  cheer: (B, D, t, k) => { for (let i = 0; i < 4; i++) noise(B, D, t + i * .05, { f: 700 + i * 350, q: 1.5, a: .2, hold: .3, v: .1 * k, d: .8, pan: i % 2 ? .5 : -.5, wet: .4 }); },
  whap: (B, D, t, k, p) => { thud(B, D, t, 250 * p, .4 * k, .15); noise(B, D, t, { f: 2000, v: .3 * k, d: .08 }); },
  clack: (B, D, t, k, p) => { osc(B, D, t, { f: 2400 * p, v: .1 * k, d: .03 }); noise(B, D, t, { f: 4000, q: 3, v: .1 * k, d: .02 }); },
  place: (B, D, t, k, p) => { thud(B, D, t, 260 * p, .3 * k, .1); noise(B, D, t, { f: 1500, q: 2, v: .15 * k, d: .04, wet: .3 }); },
  build: (B, D, t, k, p) => { SFX.place(B, D, t, k, p); SFX.place(B, D, t + .09, k * .7, p * 1.3); },
  clunk: (B, D, t, k) => { thud(B, D, t, 140, .4 * k, .12); noise(B, D, t, { f: 2000, q: 2, v: .2 * k, d: .05 }); bell(B, D, t + .05, 1800, .04 * k, .3); },
  snap: (B, D, t, k) => { noise(B, D, t, { f: 2500, v: .4 * k, d: .08 }); osc(B, D, t, { type: 'sawtooth', f: 200, f2: 60, v: .1 * k, d: .3, lp: 1500 }); },
  boing: (B, D, t, k, p) => osc(B, D, t, { f: 150 * p, f2: 400, v: .2 * k, d: .4, vib: 25 }),
};
export function playSfx(B, name, t, k = 1, streak = 0) {
  const f = SFX[name]; if (!f) return false;
  f(B, B.sfx, t, Math.min(1.5, k), 1 + (Math.random() * 2 - 1) * T.pitchJitter, streak);
  if (name === 'boom' || name === 'win' || name === 'lose' || name === 'holy' || name === 'cannon' || name === 'seal') {
    const g = B.duck.gain, lo = 10 ** (-T.duckDb / 20); g.cancelScheduledValues(t); g.setTargetAtTime(lo, t, .02); g.setTargetAtTime(1, t + T.duckSec, .15);
  }
  return true;
}

// ---------------------------------------------------------------- music
/** One melody note. style 'speaker' is the bare PC speaker; 'temple' arranges it. */
export function note(B, dest, t, ona, d, style = 'temple', v = 1, inst = 'flute') {
  if (!ona) return; const f = ona2freq(ona);
  if (style === 'speaker') { osc(B, dest, t, { type: 'square', f, a: .003, hold: Math.max(0, d - .01), d: .01, v: .07 * v, lp: 5000 }); return; }
  const h = Math.max(0, d - .04);
  if (inst === 'harp') { osc(B, dest, t, { type: 'triangle', f, v: .2 * v, d: Math.max(.5, d * 1.5), wet: .5 }); osc(B, dest, t, { f: f * 2, v: .06 * v, d: .3, wet: .5 }); osc(B, dest, t, { type: 'sawtooth', f, v: .05 * v, d: .12, lp: 3000 }); }
  else if (inst === 'bell') { osc(B, dest, t, { f, v: .16 * v, d: Math.max(.6, d * 1.4), wet: .6 }); osc(B, dest, t, { f: f * 3.01, v: .04 * v, d: .3, wet: .6 }); osc(B, dest, t, { f: f * 2, v: .05 * v, d: .5 }); }
  else if (inst === 'brass') { for (const det of [-6, 6]) osc(B, dest, t, { type: 'sawtooth', f, a: .03, hold: h, d: .12, v: .06 * v, lp: 2200, lp2: 900, det, wet: .4 }); }
  else if (inst === 'reed') { osc(B, dest, t, { type: 'square', f, a: .03, hold: h, d: .1, v: .07 * v, lp: 1600, q: 2, vib: 1, wet: .45 }); }
  else { osc(B, dest, t, { f, a: .03, hold: h, d: .12, v: .17 * v, vib: 1, wet: .5 }); osc(B, dest, t, { type: 'triangle', f: f * 2, a: .04, hold: h, d: .1, v: .03 * v, wet: .5 }); noise(B, dest, t, { f: f * 2, q: 4, a: .02, v: .02 * v, d: .08 }); }
}
function pad(B, dest, t, ch, v = 1) {
  for (const [i, iv] of [0, ch.third, 7, 12].entries()) osc(B, dest, t, { type: 'sawtooth', f: ona2freq(ch.root + 12 + iv), a: Math.min(.4, ch.d * .4), hold: Math.max(0, ch.d * .6), d: .6, v: .018 * v, lp: 900, det: (i - 1.5) * 6, wet: .7, pan: (i - 1.5) * .35 });
  osc(B, dest, t, { f: ona2freq(ch.root), a: .02, hold: ch.d * .5, d: ch.d * .5, v: .14 * v });
}
function drum(B, dest, t, kind, v = 1) {
  if (kind === 0) osc(B, dest, t, { f: 120, f2: 45, v: .3 * v, d: .25 });
  else if (kind === 1) { noise(B, dest, t, { f: 1800, v: .1 * v, d: .12, wet: .3 }); osc(B, dest, t, { f: 200, f2: 150, v: .1 * v, d: .1 }); }
  else noise(B, dest, t, { type: 'highpass', f: 7000, v: .035 * v, d: .04 });
}
/** Turn a sequence into a time-sorted list of playable events. */
export function arrange(seq, { style = 'temple', inst = 'flute', drums = 0, v = 1, under = null } = {}) {
  // `under` lists the spans a singer covers; the instruments make room there
  const sung = t => !!under && under.some(([a, b]) => t >= a - T.singDuckInSec && t < b);
  const ev = seq.notes.filter(n => n.ona).map(n => { const k = sung(n.t) ? T.singLeadDuck : 1; return { t: n.t, play: (B, D, t) => note(B, D, t, n.ona, n.on, style, v * k, inst) }; });
  if (style !== 'speaker' && seq.len > 1) {
    const beat = 1 / seq.tempo, bed = under ? v * T.singBedDuck : v;
    for (const ch of harmony(seq)) {
      ev.push({ t: ch.t, play: (B, D, t) => pad(B, D, t, ch, bed) });
      [0, 7, 12, ch.third + 12].forEach((iv, i) => { const t = ch.t + i * beat; if (t < seq.len) ev.push({ t, play: (B, D, at) => note(B, D, at, ch.root + 12 + iv, beat, style, .35 * bed, 'harp') }); });
      if (drums) for (let i = 0; i < 8; i++) { const t = ch.t + i * beat / 2; if (t < seq.len) ev.push({ t, play: (B, D, at) => drum(B, D, at, i % 4 === 0 ? 0 : i % 4 === 2 ? 1 : 2, drums * v) }); }
    }
  }
  return ev.sort((a, b) => a.t - b.t);
}

/** A looping bed of air for each kind of place. */
export function ambience(B, kind, t) {
  const c = B.ctx, g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 1.5); g.connect(B.amb);
  const srcs = [];
  const bed = (type, f, q, v, lfo = .1) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), a = c.createGain(), l = c.createOscillator(), lg = c.createGain(); s.buffer = B.nb; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; a.gain.value = v; l.frequency.value = lfo; lg.gain.value = v * .5; l.connect(lg); lg.connect(a.gain); s.connect(fl); fl.connect(a); a.connect(g); s.start(t, Math.random()); l.start(t); srcs.push(s, l); };
  const drone = (f, v) => { for (const m of [1, 1.5, 2.005]) { const o = c.createOscillator(), a = c.createGain(); o.frequency.value = f * m; a.gain.value = v / m; o.connect(a); a.connect(g); o.start(t); srcs.push(o); } };
  if (kind === 'wind') { bed('bandpass', 400, .7, .25, .08); bed('bandpass', 900, 2, .05, .13); }
  else if (kind === 'sea') { bed('lowpass', 600, .5, .4, .12); bed('highpass', 3000, .5, .03, .12); }
  else if (kind === 'rain') { bed('highpass', 1500, .5, .15, .2); bed('lowpass', 400, .5, .2, .1); }
  else if (kind === 'hall') { bed('lowpass', 250, .7, .3, .07); drone(55, .05); }
  else if (kind === 'cave') { bed('lowpass', 180, 1, .4, .1); drone(49, .06); }
  else if (kind === 'space') { drone(41, .08); bed('bandpass', 200, 3, .1, .05); }
  else if (kind === 'fire') { bed('lowpass', 500, .7, .2, .3); }
  else bed('bandpass', 600, .5, .06, .1);
  return { stop(at) { g.gain.cancelScheduledValues(at); g.gain.setTargetAtTime(0, at, .3); for (const s of srcs) s.stop(at + 1.5); } };
}
