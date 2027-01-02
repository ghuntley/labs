// Every sound is synthesized here, for live play or offline rendering.
const mtof = m => 440 * 2 ** ((m - 69) / 12);

export function makeSynth(ctx, out) {
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = noise.getChannelData(0);
  let s = 22222; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(out);
  const sfx = ctx.createGain(), mus = ctx.createGain(), amb = ctx.createGain(); sfx.connect(comp); mus.connect(comp); amb.connect(comp);
  // reverb from decaying noise
  const len = ctx.sampleRate * 3.2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const ch = ir.getChannelData(c); for (let i = 0; i < len; i++) ch[i] = (rnd() * 2 - 1) * (1 - i / len) ** 3.2; }
  const verb = ctx.createConvolver(); verb.buffer = ir; const vout = ctx.createGain(); vout.gain.value = 0.5; verb.connect(vout); vout.connect(comp);
  // a panned branch for sounds that come from somewhere
  let out2 = sfx;
  const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null; if (panner) panner.connect(sfx);
  // each bus sends to the reverb through its own level, so turning one down quiets its tail too
  const sends = new Map([sfx, mus, amb].map(b => { const g = ctx.createGain(); g.connect(verb); return [b, g]; }));
  const send = (node, k, dest) => { if (k > 0) { const g = ctx.createGain(); g.gain.value = k; node.connect(g); g.connect(sends.get(dest) || sends.get(sfx)); } };
  const level = (bus, v, glide = 0) => { for (const n of [bus, sends.get(bus)]) { const p = n.gain, t = ctx.currentTime; p.cancelScheduledValues(t); if (glide) { p.setValueAtTime(p.value, t); p.setTargetAtTime(v, t, glide); } else p.value = v; } };
  send(mus, 0.5);

  const env = (g, t, a, peak, dur) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur); };
  function tone(t, f, dur, { type = 'sine', vol = 0.2, a = 0.005, to = 0, dest = out2, rev = 0.15, lp = 0, detune = 0 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + dur);
    env(g, t, a, vol, dur);
    let n = o; if (lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); n = fl; }
    n.connect(g); g.connect(dest); send(g, rev, dest); o.start(t); o.stop(t + a + dur + 0.05);
  }
  function hiss(t, dur, { f = 1000, to = 0, q = 1, type = 'bandpass', vol = 0.2, a = 0.005, dest = out2, rev = 0.1 } = {}) {
    const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); src.buffer = noise; src.loop = true;
    fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q; if (to) fl.frequency.exponentialRampToValueAtTime(to, t + a + dur);
    env(g, t, a, vol, dur); src.connect(fl); fl.connect(g); g.connect(dest); send(g, rev, dest); src.start(t, rnd() * 1.5); src.stop(t + a + dur + 0.05);
  }
  const piano = (t, m, vol = 0.12, dur = 2.5, dest = mus) => { const f = mtof(m); tone(t, f, dur, { vol, dest, rev: 0.3 }); tone(t, f * 2, dur * 0.5, { vol: vol * 0.35, dest, type: 'triangle' }); tone(t, f * 3, dur * 0.25, { vol: vol * 0.12, dest }); tone(t, f * 1.003, dur * 0.8, { vol: vol * 0.4, dest }); };
  const pad = (t, m, dur, vol = 0.04, lp = 700) => { for (const dt of [-8, 7]) tone(t, mtof(m), dur * 0.6, { type: 'sawtooth', vol, a: dur * 0.4, lp, dest: mus, detune: dt, rev: 0.4 }); };
  const bell = (t, m, vol = 0.08, dest = out2) => { const f = mtof(m); tone(t, f, 1.6, { vol, dest, rev: 0.5 }); tone(t, f * 2.76, 0.7, { vol: vol * 0.4, dest, rev: 0.5 }); tone(t, f * 5.4, 0.3, { vol: vol * 0.2, dest }); };
  function growl(t, dur = 2.2, vol = 0.5) {
    const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(), fl = ctx.createBiquadFilter(), am = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(48, t); o.frequency.linearRampToValueAtTime(62, t + dur * 0.4); o.frequency.linearRampToValueAtTime(34, t + dur);
    lfo.frequency.value = 23; lg.gain.value = 0.5; am.gain.value = 0.6; lfo.connect(lg); lg.connect(am.gain);
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(180, t); fl.frequency.linearRampToValueAtTime(520, t + dur * 0.4); fl.frequency.linearRampToValueAtTime(120, t + dur); fl.Q.value = 3;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(am); am.connect(fl); fl.connect(g); g.connect(sfx); send(g, 0.8);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
    hiss(t, dur * 0.7, { f: 220, to: 90, type: 'lowpass', vol: vol * 0.8, a: dur * 0.3, rev: 0.8 });
  }

  const S = {
    swing: (t, v, k) => hiss(t, 0.14, { f: 500 * k, to: 2200 * k, q: 1.5, vol: 0.16 * v, a: 0.04 }),
    hit: (t, v, k) => { tone(t, 150 * k, 0.14, { to: 50, vol: 0.4 * v }); hiss(t, 0.08, { f: 1800 * k, vol: 0.25 * v }); hiss(t, 0.2, { f: 400, to: 150, vol: 0.2 * v }); },
    heavy: (t, v, k) => { tone(t, 120 * k, 0.3, { to: 35, vol: 0.55 * v }); hiss(t, 0.15, { f: 1200, to: 300, vol: 0.35 * v }); hiss(t, 0.4, { f: 300, type: 'lowpass', vol: 0.3 * v, rev: 0.4 }); },
    clank: (t, v, k) => { tone(t, 820 * k, 0.25, { type: 'square', vol: 0.05 * v, lp: 3000 }); tone(t, 1230 * k, 0.2, { vol: 0.08 * v }); },
    kill: (t, v, k) => { hiss(t, 0.7, { f: 2500 * k, to: 120, vol: 0.3 * v, rev: 0.5 }); tone(t, 220 * k, 0.5, { to: 40, vol: 0.3 * v, type: 'triangle' }); tone(t, 1320 * k, 0.5, { vol: 0.04 * v, rev: 0.6 }); },
    dodge: (t, v) => hiss(t, 0.25, { f: 300, to: 900, vol: 0.18 * v, a: 0.05 }),
    perfect: (t, v) => { bell(t, 88, 0.07 * v); bell(t + 0.06, 95, 0.05 * v); },
    flash: (t, v) => { hiss(t, 0.03, { f: 4000, type: 'highpass', vol: 0.3 * v }); hiss(t + 0.05, 0.04, { f: 2500, vol: 0.25 * v }); tone(t, 3000, 0.5, { to: 9000, vol: 0.03 * v }); hiss(t, 0.5, { f: 6000, to: 1500, vol: 0.12 * v, rev: 0.5 }); tone(t, 90, 0.25, { to: 40, vol: 0.3 * v }); },
    call: (t, v, k, far = 20) => {
      const voice = (tt, vol) => { for (const [f, g] of [[700, 1], [1150, 0.6], [2600, 0.2]]) { const o = ctx.createOscillator(), fl = ctx.createBiquadFilter(), gn = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(190 * k, tt); o.frequency.linearRampToValueAtTime(230 * k, tt + 0.12); o.frequency.linearRampToValueAtTime(160 * k, tt + 0.45); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = 5; env(gn, tt, 0.05, vol * g, 0.4); o.connect(fl); fl.connect(gn); gn.connect(sfx); send(gn, 0.6); o.start(tt); o.stop(tt + 0.6); } };
      voice(t, 0.5 * v); const gap = Math.max(0.08, far * 2 / 343 * 3);
      if (far > 8) for (let i = 1; i <= 4; i++) voice(t + gap * i + 0.15, 0.3 * v / (i * 1.3));
      tone(t, 110, 1.5, { vol: 0.12 * v, a: 0.1, rev: 0.6 });
    },
    flare: (t, v) => { hiss(t, 0.08, { f: 3000, vol: 0.3 * v }); hiss(t + 0.05, 1.6, { f: 5000, to: 2500, type: 'highpass', vol: 0.1 * v, a: 0.05 }); },
    hurt: (t, v, k) => { tone(t, 110 * k, 0.25, { to: 45, vol: 0.5 * v, type: 'triangle' }); hiss(t, 0.2, { f: 700, to: 200, vol: 0.35 * v }); },
    down: (t, v) => { tone(t, 200, 1.6, { to: 30, vol: 0.4 * v, type: 'sawtooth', lp: 500, rev: 0.6 }); },
    wind: (t, v, k) => { tone(t, 180 * k, 0.45, { to: 420 * k, vol: 0.07 * v, a: 0.15, type: 'sawtooth', lp: 1200 }); hiss(t, 0.4, { f: 800, to: 3000, vol: 0.06 * v, a: 0.2 }); },
    slam: (t, v) => { tone(t, 80, 0.6, { to: 28, vol: 0.7 * v }); hiss(t, 0.7, { f: 600, to: 80, type: 'lowpass', vol: 0.5 * v, rev: 0.5 }); },
    shot: (t, v) => { hiss(t, 0.5, { f: 3000, to: 200, type: 'lowpass', vol: 0.7 * v, a: 0.002, rev: 0.8 }); tone(t, 140, 0.2, { to: 40, vol: 0.5 * v }); },
    bolt: (t, v) => tone(t, 600, 0.3, { to: 200, vol: 0.1 * v, type: 'triangle', rev: 0.4 }),
    swipe: (t, v, k) => hiss(t, 0.2, { f: 1500 * k, to: 300, vol: 0.2 * v }),
    spawn: (t, v) => hiss(t, 0.8, { f: 200, to: 1200, vol: 0.12 * v, a: 0.4, rev: 0.5 }),
    use: (t, v) => { tone(t, 520, 0.12, { vol: 0.1 * v, type: 'triangle' }); tone(t + 0.07, 780, 0.2, { vol: 0.08 * v, type: 'triangle' }); hiss(t, 0.06, { f: 2000, vol: 0.08 * v }); },
    knock: (t, v, k) => { tone(t, 130 * k, 0.12, { to: 70, vol: 0.5 * v, rev: 0.4 }); hiss(t, 0.05, { f: 900, vol: 0.3 * v }); },
    page: (t, v) => { hiss(t, 0.18, { f: 3500, to: 6000, vol: 0.12 * v, a: 0.03 }); bell(t + 0.05, 81, 0.06 * v); bell(t + 0.15, 88, 0.05 * v); },
    pickup: (t, v, k) => { tone(t, 660 * k, 0.15, { vol: 0.1 * v }); tone(t + 0.08, 990 * k, 0.25, { vol: 0.1 * v }); },
    step: (t, v) => { [62, 69, 74].forEach((m, i) => piano(t + i * 0.09, m + 12, 0.07 * v, 1.5, sfx)); },
    deny: (t, v) => tone(t, 140, 0.1, { type: 'square', vol: 0.05 * v, lp: 600 }),
    ui: (t, v) => { hiss(t, 0.05, { f: 3000, vol: 0.08 * v }); tone(t, 400, 0.05, { vol: 0.05 * v }); },
    confirm: (t, v) => { piano(t, 62, 0.1 * v, 2, sfx); piano(t, 69, 0.08 * v, 2, sfx); },
    foot: (t, v, k) => hiss(t, 0.06, { f: 500 * k, q: 0.8, vol: 0.07 * v, rev: 0.2 }),
    growl: (t, v) => growl(t, 2.6, 0.5 * v),
    roar: (t, v) => { growl(t, 2.2, 0.7 * v); hiss(t, 1.6, { f: 900, to: 200, vol: 0.3 * v, a: 0.2, rev: 0.7 }); },
    quake: (t, v) => { hiss(t, 2.2, { f: 160, to: 50, type: 'lowpass', vol: 0.8 * v, a: 0.3, rev: 0.5 }); tone(t, 45, 2, { to: 30, vol: 0.4 * v, a: 0.3 }); },
    shift: (t, v) => { tone(t, 70, 2, { to: 110, vol: 0.15 * v, a: 0.5, type: 'sawtooth', lp: 300, rev: 0.6 }); hiss(t, 1.8, { f: 300, to: 900, q: 6, vol: 0.2 * v, a: 0.5, rev: 0.6 }); },
    thunder: (t, v) => { hiss(t, 0.3, { f: 2000, to: 300, vol: 0.5 * v }); hiss(t + 0.1, 3, { f: 300, to: 60, type: 'lowpass', vol: 0.8 * v, a: 0.1, rev: 0.6 }); },
    door: (t, v) => { tone(t, 90, 0.3, { to: 50, vol: 0.5 * v, rev: 0.6 }); hiss(t, 0.1, { f: 600, vol: 0.4 * v, rev: 0.6 }); },
    creak: (t, v) => tone(t, 300, 0.7, { to: 520, type: 'sawtooth', vol: 0.03 * v, lp: 1500, a: 0.1 }),
    sos: (t, v) => { let o = 0; for (const n of [0, 0, 0, 1, 1, 1, 0, 0, 0]) { S.knock(t + o, v * 0.8, 0.8); o += n ? 0.5 : 0.22; } },
    phone: (t, v) => { for (let r = 0; r < 2; r++) for (let i = 0; i < 12; i++) tone(t + r * 1.4 + i * 0.05, i % 2 ? 1100 : 1400, 0.05, { vol: 0.05 * v, type: 'square', lp: 3000 }); },
    static: (t, v) => hiss(t, 0.8, { f: 2500, q: 0.5, vol: 0.12 * v, a: 0.02 }),
    whisper: (t, v) => { for (let i = 0; i < 6; i++) hiss(t + i * 0.16 + rnd() * 0.05, 0.14, { f: 1500 + rnd() * 2500, q: 4, vol: 0.12 * v, a: 0.05, rev: 0.7 }); },
    heart: (t, v) => { tone(t, 60, 0.15, { to: 40, vol: 0.5 * v }); tone(t + 0.25, 55, 0.15, { to: 38, vol: 0.35 * v }); },
    chime: (t, v) => [74, 78, 81, 86].forEach((m, i) => bell(t + i * 0.12, m, 0.06 * v)),
    power: (t, v) => tone(t, 120, 1, { to: 30, vol: 0.2 * v, type: 'sawtooth', lp: 400 }),
    fire: (t, v) => hiss(t, 1.5, { f: 400, to: 1500, vol: 0.3 * v, a: 0.3 }),
    win: (t, v) => [50, 57, 62, 66, 69, 74].forEach((m, i) => piano(t + i * 0.14, m, 0.1 * v, 3.5, sfx)),
    wave: (t, v) => { tone(t, 73, 1.2, { vol: 0.3 * v, type: 'sawtooth', lp: 400, a: 0.05, rev: 0.5 }); tone(t, 77.8, 1.2, { vol: 0.2 * v, type: 'sawtooth', lp: 400, a: 0.05 }); },
    type: (t, v) => hiss(t, 0.02, { f: 2500 + rnd() * 1500, vol: 0.05 * v, rev: 0 }),
    // set pieces
    tape: (t, v) => { for (let i = 0; i < 10; i++) hiss(t + i * 0.025, 0.015, { f: 5000, q: 3, vol: 0.12 * v }); tone(t + 0.26, 2400, 0.05, { vol: 0.05 * v, type: 'square', lp: 4000 }); },
    tick: (t, v, k) => hiss(t, 0.012, { f: 4500 * k, q: 4, vol: 0.1 * v, rev: 0 }),
    laser: (t, v) => { tone(t, 1800, 0.08, { vol: 0.07 * v, type: 'square', lp: 4000 }); tone(t + 0.12, 2400, 0.12, { vol: 0.07 * v, type: 'square', lp: 4000 }); },
    measured: (t, v) => { S.tape(t, v, 1); piano(t + 0.2, 69, 0.08 * v, 1.6, sfx); piano(t + 0.3, 76, 0.07 * v, 1.6, sfx); },
    pulse: (t, v, k) => { tone(t, 220 * k, 0.08, { vol: 0.16 * v, type: 'triangle', rev: 0.05 }); hiss(t, 0.02, { f: 3000, vol: 0.06 * v, rev: 0 }); },
    miss: (t, v) => { tone(t, 110, 0.12, { to: 80, vol: 0.2 * v, type: 'triangle' }); hiss(t, 0.08, { f: 500, vol: 0.1 * v }); },
    good: (t, v, k) => bell(t, 76 + Math.round(k), 0.05 * v),
    haul: (t, v, k) => { hiss(t, 0.3, { f: 700 * k, to: 1600, q: 2, vol: 0.25 * v, a: 0.04 }); tone(t, 180 * k, 0.25, { to: 260, type: 'sawtooth', vol: 0.04 * v, lp: 900 }); tone(t, 90, 0.15, { to: 60, vol: 0.3 * v }); },
    dig: (t, v, k) => { hiss(t, 0.18, { f: 900 * k, to: 300, vol: 0.35 * v }); tone(t, 100, 0.12, { to: 55, vol: 0.35 * v }); hiss(t + 0.1, 0.25, { f: 2500, vol: 0.08 * v, a: 0.05 }); },
    crank: (t, v, k) => { for (let i = 0; i < 5; i++) { hiss(t + i * 0.045, 0.02, { f: 2200 * k, q: 3, vol: 0.3 * v }); tone(t + i * 0.045, 400 * k, 0.03, { vol: 0.06 * v, type: 'square', lp: 2000 }); } },
    tune: (t, v, k) => { hiss(t, 0.3, { f: 1500 * k, to: 3000, q: 2, vol: 0.15 * v }); tone(t, 500 * k, 0.3, { to: 900 * k, vol: 0.06 * v }); },
    burn: (t, v) => { hiss(t, 0.6, { f: 500, to: 2200, vol: 0.3 * v, a: 0.05 }); for (let i = 0; i < 6; i++) hiss(t + rnd() * 0.5, 0.01, { f: 4000, vol: 0.2 * v }); },
    climb: (t, v, k) => { tone(t, 300 * k, 0.2, { vol: 0.08 * v, type: 'square', lp: 1500, rev: 0.4 }); tone(t, 120, 0.12, { to: 70, vol: 0.35 * v }); hiss(t, 0.15, { f: 600, vol: 0.15 * v }); },
    focus: (t, v) => { tone(t, 900, 0.5, { to: 1300, vol: 0.025 * v, a: 0.1 }); hiss(t, 0.5, { f: 2000, to: 3500, q: 6, vol: 0.05 * v, a: 0.1 }); },
    shutter: (t, v) => { hiss(t, 0.025, { f: 3500, vol: 0.45 * v, rev: 0.2 }); tone(t, 240, 0.05, { to: 120, vol: 0.3 * v }); hiss(t + 0.07, 0.04, { f: 2200, vol: 0.35 * v, rev: 0.2 }); for (let i = 0; i < 4; i++) hiss(t + 0.25 + i * 0.04, 0.02, { f: 4000, q: 3, vol: 0.1 * v }); },
    seek: (t, v, k) => { bell(t, 69 + Math.round(k), 0.07 * v); tone(t, 110, 0.6, { vol: 0.12 * v, a: 0.05, rev: 0.5 }); },
    cry: (t, v, k) => { for (const [f, g] of [[800, 1], [1300, 0.5]]) { tone(t, 330 * k, 0.5, { to: 260 * k, type: 'sawtooth', vol: 0.06 * v * g, a: 0.1, lp: f * 1.5, rev: 0.8 }); tone(t + 0.7, 320 * k, 0.4, { to: 250 * k, type: 'sawtooth', vol: 0.05 * v * g, a: 0.08, lp: f * 1.5, rev: 0.8 }); } },
    lift: (t, v) => { hiss(t, 0.3, { f: 400, to: 900, vol: 0.2 * v, a: 0.08 }); tone(t, 90, 0.15, { to: 60, vol: 0.25 * v }); },
    noticed: (t, v) => { tone(t, 55, 0.9, { to: 70, type: 'sawtooth', vol: 0.2 * v, lp: 300, a: 0.2, rev: 0.5 }); tone(t, 1400, 0.8, { to: 1500, vol: 0.02 * v, a: 0.3, rev: 0.6 }); },
    staged: (t, v) => piano(t, 57, 0.06 * v, 3, sfx),
    // combat
    riposte: (t, v) => { S.heavy(t, v, 0.9); bell(t, 84, 0.08 * v); bell(t + 0.04, 91, 0.06 * v); hiss(t, 0.5, { f: 6000, to: 1000, vol: 0.15 * v, rev: 0.5 }); },
    blink: (t, v) => { hiss(t, 0.25, { f: 3000, to: 300, vol: 0.2 * v, a: 0.02, rev: 0.5 }); tone(t, 300, 0.2, { to: 80, vol: 0.12 * v }); },
    shockwave: (t, v) => { S.slam(t, v); hiss(t, 1.4, { f: 200, to: 1200, vol: 0.3 * v, a: 0.1, rev: 0.5 }); },
    pull: (t, v) => { hiss(t, 0.9, { f: 200, to: 1500, q: 1.5, vol: 0.3 * v, a: 0.7, rev: 0.4 }); tone(t, 50, 0.9, { to: 90, type: 'sawtooth', vol: 0.15 * v, lp: 300, a: 0.6 }); },
    crack: (t, v) => { for (let i = 0; i < 7; i++) hiss(t + i * 0.12 + rnd() * 0.05, 0.05, { f: 600 + rnd() * 1500, vol: 0.25 * v, rev: 0.3 }); hiss(t, 1, { f: 150, type: 'lowpass', vol: 0.4 * v, a: 0.5 }); },
    coin: (t, v) => { [0, 0.32, 0.52, 0.65, 0.73, 0.79].forEach((d, i) => { const g = v / (1 + i * 0.6); tone(t + d, 3150, 0.5, { vol: 0.07 * g, rev: 0.8 }); tone(t + d, 4720, 0.35, { vol: 0.05 * g, rev: 0.8 }); tone(t + d, 6230, 0.2, { vol: 0.03 * g, rev: 0.8 }); }); },
    glass: (t, v) => { hiss(t, 0.5, { f: 5000, type: 'highpass', vol: 0.4 * v, a: 0.002, rev: 0.4 }); tone(t, 140, 0.15, { to: 60, vol: 0.4 * v }); for (let i = 0; i < 14; i++) tone(t + rnd() * 0.7, 3000 + rnd() * 5000, 0.15, { vol: 0.04 * v, rev: 0.4 }); },
    falling: (t, v) => { S.flare(t, v * 0.6); tone(t + 0.2, 500, 3, { to: 60, vol: 0.05 * v, a: 0.3, rev: 0.9 }); hiss(t + 0.2, 3, { f: 1500, to: 150, vol: 0.1 * v, a: 0.3, rev: 0.9 }); },
  };

  // ---- score: slow modal harmony, sparse piano, a pulse when fighting
  const MODES = {
    title: { root: 50, prog: [[0, 7, 12, 15], [-4, 3, 8, 12], [-2, 5, 10, 14], [-5, 2, 7, 10]], mel: [12, 15, 19, 22, 24, 17], bar: 6 },
    home: { root: 53, prog: [[0, 7, 11, 16], [-3, 4, 7, 12], [5, 12, 16, 19], [7, 14, 17, 23]], mel: [12, 14, 16, 19, 21, 24], bar: 5 },
    deep: { root: 38, prog: [[0, 7, 13], [1, 8, 12], [0, 6, 13], [-2, 5, 11]], mel: [24, 25, 30, 31, 27], bar: 8, sparse: true },
    night: { root: 45, prog: [[0, 7, 10, 15], [-4, 3, 7, 10], [3, 10, 14, 17], [-2, 5, 9, 14]], mel: [12, 15, 17, 19, 22], bar: 6 },
    sorrow: { root: 48, prog: [[0, 7, 12, 15], [-4, 3, 8, 15], [3, 10, 15, 19], [-2, 5, 10, 14]], mel: [12, 14, 15, 19, 22, 24], bar: 6 },
    dread: { root: 40, prog: [[0, 1, 7], [0, 6, 11], [-1, 6, 12], [0, 1, 6]], mel: [24, 25, 30], bar: 7, sparse: true },
    wonder: { root: 52, prog: [[0, 7, 14, 16], [2, 9, 14, 18], [-3, 4, 11, 16], [4, 11, 14, 19]], mel: [12, 14, 16, 18, 19, 23, 26], bar: 6 },
  };
  function bar(t, mode, i, heat = 0) {
    const M = MODES[mode] || MODES.deep, ch = M.prog[i % M.prog.length];
    ch.forEach((n, j) => pad(t + j * 0.2, M.root + n + (M.root < 44 ? 12 : 0), M.bar * 1.3, M.sparse ? 0.018 : 0.022, M.sparse ? 380 : 800));
    tone(t, mtof(M.root - (M.root > 44 ? 12 : 0)), M.bar, { vol: 0.12, a: 1.5, dest: mus });
    const notes = M.sparse ? (rnd() < 0.6 ? 1 : 2) : 4 + ((rnd() * 3) | 0);
    for (let j = 0; j < notes; j++) piano(t + (j + rnd() * 0.5) * M.bar / notes, M.root + M.mel[(rnd() * M.mel.length) | 0] + (M.sparse ? 0 : 0), M.sparse ? 0.05 : 0.07, 3);
    if (heat > 0) pulse(t, M, heat, M.bar);
    return M.bar;
  }
  function pulse(t, M, heat, dur) {
    const beat = 60 / 104;
    for (let b = 0; b * beat < dur - 0.01; b++) {
      const tt = t + b * beat;
      tone(tt, 90, 0.25, { to: 40, vol: 0.35 * heat, dest: mus, rev: 0.1 });
      if (b % 2) hiss(tt, 0.15, { f: 1800, vol: 0.1 * heat, dest: mus, rev: 0.3 });
      for (let e = 0; e < 2; e++) tone(tt + e * beat / 2, mtof((M.root < 44 ? M.root : M.root - 12) + (b % 4 === 3 && e ? 1 : 0)), 0.2, { type: 'sawtooth', vol: 0.07 * heat, lp: 500, dest: mus });
      if (heat > 0.8 && b % 4 === 0) tone(tt, mtof(M.root + 24 + 1), beat * 3, { type: 'sawtooth', vol: 0.025, lp: 1800, a: 0.3, dest: mus });
    }
  }
  // ---- ambience beds
  const BEDS = { deep: [110, 'lowpass', 0.5], wind: [400, 'bandpass', 0.14], rain: [2200, 'bandpass', 0.03], sea: [500, 'lowpass', 0.22], city: [250, 'lowpass', 0.24], birds: [600, 'bandpass', 0.06], night: [4500, 'bandpass', 0.05], bar: [500, 'bandpass', 0.13], lab: [140, 'lowpass', 0.25], hall: [150, 'lowpass', 0.28], hull: [120, 'lowpass', 0.45], room: [200, 'lowpass', 0.12], shop: [300, 'lowpass', 0.13], dream: [800, 'bandpass', 0.07] };
  function bed(kind, t = ctx.currentTime) {
    const [f, type, vol] = BEDS[kind] || BEDS.room;
    const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    src.buffer = noise; src.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = kind === 'night' ? 8 : 0.7;
    lfo.frequency.value = kind === 'sea' ? 0.12 : kind === 'night' ? 9 : 0.09; lg.gain.value = vol * 0.5; lfo.connect(lg); lg.connect(g.gain);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 2);
    src.connect(fl); fl.connect(g); g.connect(amb); src.start(t, rnd()); lfo.start(t);
    return () => { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, 0.5); lg.gain.setTargetAtTime(0, n, 0.3); src.stop(n + 2.5); lfo.stop(n + 2.5); };
  }
  function chirp(t, kind) {
    if (kind === 'birds') { const f = 2500 + rnd() * 1500; for (let i = 0; i < 3; i++) tone(t + i * 0.13, f, 0.08, { to: f * 1.3, vol: 0.02, dest: amb, rev: 0.4 }); }
    else if (kind === 'deep' || kind === 'hull' || kind === 'hall') tone(t, 60 + rnd() * 80, 3, { to: 40 + rnd() * 30, vol: 0.05, a: 1.2, type: 'triangle', dest: amb, rev: 0.9 });
    else if (kind === 'city') tone(t, 400, 0.3, { vol: 0.012, type: 'square', lp: 900, dest: amb, rev: 0.6 });
  }
  return { sfx, mus, amb, verb, level, S, bar, pulse, bed, chirp, piano, pad, bell, tone, hiss, growl, MODES,
    play(name, v = 1, k = 1, extra, t = ctx.currentTime, pan = 0) {
      if (pan && panner) { panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), t); out2 = panner; }
      S[name]?.(t, v, k, extra); out2 = sfx;
    } };
}
