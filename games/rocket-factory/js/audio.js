// All sound is synthesised here with Web Audio. No samples.
import { audioSession } from '../../audio-session.js';
import { feel as F } from './tuning.js';

const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
// D major-ish, hopeful: Dmaj9 · Bm9 · Gmaj7 · A6sus
const CHORDS = [[50, 57, 61, 64, 66], [47, 54, 57, 61, 62], [43, 50, 54, 57, 59], [45, 52, 57, 59, 64]];
const LIFT = [[43, 55, 59, 62, 66], [45, 57, 61, 64, 69], [42, 54, 57, 61, 64], [47, 54, 59, 62, 66]];
const SCALE = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86, 88];

export function engine(ctx, out) {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 3; comp.attack.value = 0.003; comp.release.value = 0.2;
  const makeup = ctx.createGain(); makeup.gain.value = 1.0;
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.1;
  comp.connect(makeup); makeup.connect(limit); limit.connect(out);
  const bus = (v) => { const g = ctx.createGain(); g.gain.value = v; g.connect(comp); return g; };
  const sfx = bus(2), music = bus(1), duck = ctx.createGain(), amb = bus(1);
  music.disconnect(); music.connect(duck); duck.connect(comp);

  const len = ctx.sampleRate * 2, noise = ctx.createBuffer(1, len, ctx.sampleRate), d = noise.getChannelData(0);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < len; i++) d[i] = rnd() * 2 - 1;

  // Reverb from a generated impulse.
  const ir = ctx.createBuffer(2, ctx.sampleRate * 2.6, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const a = ir.getChannelData(c); for (let i = 0; i < a.length; i++) a[i] = (rnd() * 2 - 1) * (1 - i / a.length) ** 3; }
  const verb = ctx.createConvolver(); verb.buffer = ir;
  const verbOut = ctx.createGain(); verbOut.gain.value = 0.5; verb.connect(verbOut); verbOut.connect(comp);
  const send = (node, v) => { const g = ctx.createGain(); g.gain.value = v; node.connect(g); g.connect(verb); return g; };
  send(music, 0.35); send(sfx, 0.1);
  const delay = ctx.createDelay(1); delay.delayTime.value = 0.36;
  const fb = ctx.createGain(); fb.gain.value = 0.32;
  const dOut = ctx.createGain(); dOut.gain.value = 0.35;
  delay.connect(fb); fb.connect(delay); delay.connect(dOut); dOut.connect(music);

  let voices = 0;
  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  function tone(dest, t, f, dur, { type = 'sine', v = 0.2, a = 0.004, to = 0, detune = 0, lp = 0, pan = 0 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    env(g, t, a, v, dur);
    let n = o;
    if (lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); n = fl; }
    n.connect(g);
    out2(g, dest, pan);
    o.start(t); o.stop(t + a + dur + 0.05);
    return g;
  }
  function out2(g, dest, pan) {
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(dest); } else g.connect(dest);
  }
  function hiss(dest, t, dur, { type = 'bandpass', f = 1000, to = 0, q = 1, v = 0.2, a = 0.003, pan = 0 } = {}) {
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true;
    fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (to) fl.frequency.exponentialRampToValueAtTime(to, t + a + dur);
    env(g, t, a, v, dur);
    s.connect(fl); fl.connect(g); out2(g, dest, pan);
    s.start(t, rnd() * 1.5); s.stop(t + a + dur + 0.05);
  }
  const bell = (dest, t, m, v = 0.12, dur = 0.8, pan = 0) => {
    if (dest === sfx) v *= 0.9;
    tone(dest, t, mtof(m), dur, { v, pan });
    tone(dest, t, mtof(m) * 2.01, dur * 0.5, { v: v * 0.35, pan });
    tone(dest, t, mtof(m) * 3.98, dur * 0.2, { v: v * 0.12, pan });
  };

  const S = {
    click: (t, p) => { tone(sfx, t, 900 * p, 0.05, { type: 'triangle', v: 0.07, to: 600 }); },
    select: (t, p) => { tone(sfx, t, 520 * p, 0.06, { type: 'triangle', v: 0.12 }); tone(sfx, t + 0.04, 780 * p, 0.08, { type: 'triangle', v: 0.1 }); },
    place: (t, p) => {
      tone(sfx, t, 150 * p, 0.18, { v: 0.32, to: 48 });
      hiss(sfx, t, 0.08, { f: 1800 * p, q: 1.2, v: 0.25 });
      tone(sfx, t + 0.01, 310 * p, 0.12, { type: 'square', v: 0.05, lp: 1400 });
      tone(sfx, t + 0.07, 1240 * p, 0.1, { type: 'triangle', v: 0.06 });
      hiss(sfx, t + 0.02, 0.25, { type: 'lowpass', f: 700, to: 200, v: 0.18 });
    },
    belt: (t, p, i = 0) => {
      const m = SCALE[Math.min(SCALE.length - 1, i)];
      tone(sfx, t, mtof(m), 0.12, { type: 'triangle', v: 0.08 });
      hiss(sfx, t, 0.025, { f: 3200, q: 2, v: 0.08 });
    },
    tick: (t, p, i = 0) => tone(sfx, t, mtof(SCALE[i % 10] + 12), 0.03, { v: 0.035 }),
    remove: (t, p) => {
      hiss(sfx, t, 0.22, { f: 2400 * p, to: 300, q: 1.5, v: 0.16 });
      tone(sfx, t, 220 * p, 0.16, { type: 'square', v: 0.07, to: 70, lp: 900 });
      tone(sfx, t + 0.05, 120, 0.12, { v: 0.2, to: 50 });
    },
    rotate: (t, p) => { hiss(sfx, t, 0.05, { f: 2500, q: 2, v: 0.14 }); tone(sfx, t, 400 * p, 0.06, { type: 'square', v: 0.04, to: 600, lp: 2000 }); },
    refuse: (t) => { tone(sfx, t, 180, 0.08, { type: 'triangle', v: 0.14 }); tone(sfx, t + 0.09, 140, 0.12, { type: 'triangle', v: 0.14 }); },
    got: (t, p, i = 0) => tone(sfx, t, mtof(SCALE[(i % 5) + 5]), 0.15, { v: 0.04 }),
    goal: (t) => { [74, 78, 81].forEach((m, i) => bell(sfx, t + i * 0.07, m, 0.08, 0.6)); },
    undo: (t) => tone(sfx, t, 700, 0.14, { type: 'triangle', v: 0.1, to: 350 }),
    upgrade: (t) => { [62, 66, 69, 74, 78].forEach((m, i) => bell(sfx, t + i * 0.06, m + 12, 0.07, 0.7)); hiss(sfx, t, 0.5, { f: 800, to: 6000, v: 0.06, a: 0.2 }); },
    boost: (t) => {
      tone(sfx, t, 80, 0.9, { type: 'sawtooth', v: 0.14, to: 640, lp: 1800, a: 0.05 });
      hiss(sfx, t, 0.8, { f: 300, to: 5000, v: 0.15, a: 0.3 });
      [62, 69, 74].forEach((m) => tone(sfx, t + 0.5, mtof(m), 0.8, { type: 'sawtooth', v: 0.05, lp: 2500 }));
    },
    warn: (t) => { tone(sfx, t, 440, 0.15, { type: 'triangle', v: 0.1 }); tone(sfx, t + 0.18, 370, 0.2, { type: 'triangle', v: 0.1 }); },
    phase: (t) => {
      duckNow(t, 2.5);
      [50, 57, 62, 66, 69].forEach((m, i) => { tone(sfx, t + 0.05, mtof(m), 2.2, { type: 'sawtooth', v: 0.045, a: 0.08, lp: 1800, detune: i * 3 - 6 }); });
      [74, 78, 81, 86, 90].forEach((m, i) => bell(sfx, t + i * 0.09, m, 0.09, 1.4, (i - 2) * 0.3));
      tone(sfx, t, 90, 0.8, { v: 0.5, to: 40 });
      hiss(sfx, t, 1.5, { type: 'highpass', f: 5000, v: 0.05 });
    },
    thud: (t) => { tone(sfx, t, 90, 0.6, { v: 0.6, to: 30 }); hiss(sfx, t, 0.5, { type: 'lowpass', f: 900, to: 100, v: 0.4 }); tone(sfx, t, 233, 0.5, { type: 'square', v: 0.04, lp: 800 }); },
    ping: (t) => { bell(sfx, t, 88, 0.08, 0.5); bell(sfx, t + 0.1, 93, 0.06, 0.5); },
    join: (t) => { bell(sfx, t, 81, 0.07, 0.4); bell(sfx, t + 0.12, 86, 0.07, 0.6); },
    open: (t) => hiss(sfx, t, 0.12, { f: 600, to: 1800, v: 0.16, a: 0.03 }),
    // launch
    beep: (t) => { tone(sfx, t, 880, 0.25, { type: 'square', v: 0.04, lp: 3000 }); tone(sfx, t, 440, 0.3, { v: 0.12 }); },
    go: (t) => { tone(sfx, t, 1320, 0.9, { type: 'square', v: 0.06, lp: 3000 }); tone(sfx, t, 660, 0.9, { v: 0.2 }); },
    hoist: (t) => { tone(sfx, t, 110, 2.6, { type: 'sawtooth', v: 0.03, to: 330, lp: 900, a: 0.4 }); [74, 81, 86, 93].forEach((m, i) => bell(sfx, t + 0.4 + i * 0.5, m, 0.05, 1.2)); },
    clunk: (t) => { S.thud(t); hiss(sfx, t + 0.1, 0.6, { type: 'highpass', f: 3000, v: 0.08 }); },
    roar: (t, p, dur = 9) => {
      const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noise; s.loop = true; fl.type = 'lowpass';
      fl.frequency.setValueAtTime(200, t); fl.frequency.linearRampToValueAtTime(1400, t + 1.5); fl.frequency.linearRampToValueAtTime(500, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.6); g.gain.setValueAtTime(0.3, t + dur * 0.55); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      // crackle
      const lfo = ctx.createOscillator(), lg = ctx.createGain(), am = ctx.createGain();
      lfo.type = 'sawtooth'; lfo.frequency.value = 23; lg.gain.value = 0.25; am.gain.value = 0.75; lfo.connect(lg); lg.connect(am.gain);
      s.connect(fl); fl.connect(am); am.connect(g); g.connect(sfx);
      s.start(t); lfo.start(t); s.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
      tone(sfx, t, 55, dur, { v: 0.25, a: 0.5, to: 32 });
      tone(sfx, t, 41, dur * 0.8, { type: 'sawtooth', v: 0.1, a: 0.8, lp: 160 });
      hiss(sfx, t, dur * 0.7, { f: 2500, q: 0.5, v: 0.05, a: 1 });
      api.roar = g;
    },
    sep: (t) => { tone(sfx, t, 120, 0.5, { v: 0.5, to: 35 }); hiss(sfx, t, 0.7, { f: 1500, to: 200, v: 0.3 }); },
  };
  function duckNow(t, hold = F.duckSec) {
    const g = duck.gain, lo = 10 ** (-F.duckDb / 20);
    g.cancelScheduledValues(t); g.setTargetAtTime(lo, t, 0.03); g.setTargetAtTime(1, t + hold, 0.4);
  }

  // ---- generative score, scheduled a little ahead
  const M = { on: false, step: 0, next: 0, level: 0, mode: 'calm', bpm: 96 };
  function pad(t, notes, dur, v, lp) {
    for (const m of notes) for (const dt of [-7, 7]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = dt;
      fl.type = 'lowpass'; fl.frequency.value = lp; fl.Q.value = 0.7;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + dur * 0.35); g.gain.linearRampToValueAtTime(v * 0.8, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.25);
      o.connect(fl); fl.connect(g); out2(g, music, dt > 0 ? 0.4 : -0.4);
      o.start(t); o.stop(t + dur * 1.3);
    }
  }
  function pluck(t, m, v, pan) {
    const g = tone(music, t, mtof(m), 0.35, { type: 'triangle', v, pan });
    g.connect(delay);
  }
  const kick = (t, v = 0.5) => tone(music, t, 130, 0.28, { v, to: 42 });
  function scheduleStep(i, t, spb) {
    const bar = Math.floor(i / 16), s = i % 16, epic = M.mode === 'launch' || M.mode === 'orbit';
    const ch = (epic ? LIFT : CHORDS)[bar % 4];
    const lv = M.mode === 'launch' ? 4 : M.level;
    if (s === 0) {
      pad(t, ch.slice(1), spb * 16, epic ? 0.024 : 0.03 - lv * 0.005, epic ? 2200 : 900 + lv * 250);
      if (M.mode === 'orbit') { tone(music, t, mtof(ch[0]), spb * 14, { v: 0.1, a: 0.3 }); bell(music, t, ch[4] + 12, 0.06, 2.5); }
    }
    if (M.mode === 'orbit') {
      if (s % 4 === 2) pluck(t, ch[1 + ((s >> 2) % 4)] + 12, 0.05, s % 8 ? 0.5 : -0.5);
      if (s === 8 && bar % 2) bell(music, t, ch[3] + 24, 0.035, 2);
      return;
    }
    if (M.mode === 'hush') return;
    // arp
    const pat = [0, 2, 1, 3, 2, 4, 3, 1, 0, 2, 4, 3, 1, 3, 2, 4];
    if (lv >= 1 ? s % 2 === 0 || lv >= 3 : s % 4 === 0) pluck(t, ch[1 + (pat[s] % 4)] + 12, (s % 4 === 0 ? 0.07 : 0.045), ((s % 5) - 2) * 0.25);
    if (lv >= 1 && (s === 0 || s === 6 || s === 10 || (lv >= 3 && s % 4 === 2))) tone(music, t, mtof(ch[0] - (ch[0] > 45 ? 12 : 0)), spb * 3, { type: 'triangle', v: 0.16 });
    if (lv >= 2) {
      if (s % 8 === 0 || (lv >= 3 && s % 4 === 0) || (s === 10 && lv === 2)) kick(t, epic ? 0.4 : 0.2);
      if (s % 4 === 2) hiss(music, t, 0.05, { type: 'highpass', f: 7000, v: 0.05 });
      if (lv >= 3 && s % 2 === 1) hiss(music, t, 0.03, { type: 'highpass', f: 9000, v: 0.025 });
      if (s === 4 || s === 12) hiss(music, t, 0.14, { f: 1800, q: 0.8, v: epic ? 0.16 : 0.07 });
    }
    if (lv >= 4 && s % 8 === 0) for (const m of ch.slice(1, 4)) tone(music, t, mtof(m + 12), spb * 6, { type: 'sawtooth', v: 0.025, a: 0.05, lp: 3000 });
    if (!epic && s === 0 && bar % 4 === 2) [0, 1, 2].forEach((k) => bell(music, t + k * spb * 3, ch[4 - k] + 12, 0.035, 1.6));
  }
  function pump(until = ctx.currentTime + 0.25) {
    if (!M.on) return;
    if (M.next < ctx.currentTime - 0.5) M.next = ctx.currentTime + 0.05;
    while (M.next < until) {
      const spb = 60 / M.bpm / 4;
      // intensity changes land on bar lines
      if (M.step % 16 === 0 && M.want !== undefined) M.level = M.want;
      scheduleStep(M.step++, M.next, spb);
      M.next += spb;
    }
  }

  // factory hum
  const hum = ctx.createBufferSource(); hum.buffer = noise; hum.loop = true;
  const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 240;
  const hg = ctx.createGain(); hg.gain.value = 0;
  hum.connect(hf); hf.connect(hg); hg.connect(amb); hum.start();
  const wind = ctx.createBufferSource(); wind.buffer = noise; wind.loop = true; wind.playbackRate.value = 0.7;
  const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 500; wf.Q.value = 0.6;
  const wg = ctx.createGain(); wg.gain.value = 0;
  wind.connect(wf); wf.connect(wg); wg.connect(amb); wind.start(0, 1);

  const lastAt = {};
  const api = {
    ctx, sfx, music, M, S, tone, hiss, bell, pad, kick, pluck, mtof,
    play(name, arg, delayS = 0) {
      const t = ctx.currentTime + delayS;
      if (!S[name]) return;
      if (!delayS && t - (lastAt[name] ?? -1) < 0.03) return;
      if (voices > F.maxVoices && (name === 'got' || name === 'tick' || name === 'belt')) return;
      lastAt[name] = t;
      voices++; setTimeout(() => voices--, 150);
      const fixed = ['phase', 'goal', 'upgrade', 'beep', 'go', 'boost'].includes(name);
      S[name](t, fixed ? 1 : 1 + (Math.random() * 2 - 1) * F.pitchJitter, arg);
    },
    at(name, t, arg) { S[name](t, 1, arg); },
    pump,
    startMusic() { if (!M.on) { M.on = true; M.next = ctx.currentTime + 0.1; M.step = 0; } },
    level(l) { M.want = l; },
    mode(m) {
      if (M.mode === m) return;
      M.mode = m; M.bpm = m === 'launch' ? 120 : m === 'orbit' ? 72 : 96;
      M.step = 0; M.next = ctx.currentTime + 0.08;
    },
    ambience(load, on) {
      hg.gain.setTargetAtTime(on ? Math.min(0.5, load * 0.02) : 0, ctx.currentTime, 0.5);
      wg.gain.setTargetAtTime(on ? 0.05 + Math.sin(ctx.currentTime * 0.3) * 0.02 : 0, ctx.currentTime, 1);
    },
    clank(vol) { // distant machinery texture
      const t = ctx.currentTime;
      tone(amb, t, 180 + Math.random() * 300, 0.08, { type: 'square', v: 0.02 * vol, lp: 900, pan: Math.random() * 1.6 - 0.8 });
    },
    hush() { if (api.roar) { api.roar.gain.cancelScheduledValues(ctx.currentTime); api.roar.gain.setTargetAtTime(0, ctx.currentTime, 0.1); api.roar = null; } },
    volume(s, m) { sfx.gain.value = s * 2.6; amb.gain.value = s * 1.2; music.gain.cancelScheduledValues(ctx.currentTime); music.gain.setTargetAtTime(m * 2.4, ctx.currentTime, 0.05); },
    duck: () => duckNow(ctx.currentTime),
  };
  return api;
}

export function createAudio(prefs) {
  let E = null, timer = 0;
  const session = audioSession({
    muted: prefs.muted,
    connect(ctx, master) {
      E = engine(ctx, master);
      E.volume(prefs.sfx, prefs.music);
      E.mode(wantMode); E.level(wantLevel); E.M.level = wantLevel;
      E.startMusic();
      timer = setInterval(() => { if (ctx.state === 'running') E.pump(); }, 60);
    },
  });
  let wantMode = 'calm', wantLevel = 0;
  return {
    play(n, a, d) { if (E && E.ctx.state === 'running' && !prefs.muted) E.play(n, a, d); },
    level(l) { wantLevel = l; E?.level(l); },
    mode(m) { wantMode = m; E?.mode(m); },
    ambience(l, on) { E?.ambience(l, on); },
    clank(v) { if (E && !prefs.muted && E.ctx.state === 'running') E.clank(v); },
    hush() { E?.hush(); },
    apply() { session.mute(prefs.muted); E?.volume(prefs.sfx, prefs.music); },
    get ready() { return !!E && !!timer; },
  };
}
