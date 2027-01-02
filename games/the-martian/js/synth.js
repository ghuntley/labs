// Procedural sound effects. Works on a live or an offline AudioContext.
export function makeSynth(ctx, out) {
  const sr = ctx.sampleRate, nb = ctx.createBuffer(1, sr * 2, sr), d = nb.getChannelData(0);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
  const env = (g, t, a, peak, dur) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur); };
  const tone = (t, f, dur, o = {}) => {
    const osc = ctx.createOscillator(), g = ctx.createGain(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t); if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || dur));
    env(g, t, o.a || 0.005, o.v || 0.2, dur); osc.connect(g).connect(o.out || out); osc.start(t); osc.stop(t + (o.a || 0.005) + dur + 0.05);
  };
  const noise = (t, dur, o = {}) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = nb; s.loop = true;
    f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.f || 1000, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur); f.Q.value = o.q || 1;
    env(g, t, o.a || 0.005, o.v || 0.2, dur); s.connect(f).connect(g).connect(o.out || out); s.start(t, rnd()); s.stop(t + (o.a || 0.005) + dur + 0.05);
  };
  const j = (f, k = 0.06) => f * (1 + (rnd() - 0.5) * 2 * k);
  const arp = (t, notes, gap, o) => notes.forEach((n, i) => tone(t + i * gap, n, o.dur || 0.4, o));
  const S = {
    ui: (t, v) => tone(t, 880, 0.06, { v: 0.06 * v, type: 'triangle' }),
    back: (t, v) => tone(t, 600, 0.08, { v: 0.06 * v, to: 420, type: 'triangle' }),
    tick: (t, v) => tone(t, 1400, 0.025, { v: 0.03 * v, type: 'square' }),
    step: (t, v) => { noise(t, 0.12, { f: j(700, 0.3), q: 0.8, v: 0.10 * v, a: 0.01 }); tone(t, j(90, 0.2), 0.08, { v: 0.08 * v, to: 50 }); },
    stepIn: (t, v) => { tone(t, j(140, 0.2), 0.07, { v: 0.07 * v, to: 80 }); noise(t, 0.05, { f: 2500, v: 0.03 * v }); },
    hop: (t, v) => noise(t, 0.2, { f: 500, to: 1200, v: 0.08 * v, a: 0.03 }),
    land: (t, v) => { tone(t, 80, 0.18, { v: 0.2 * v, to: 40 }); noise(t, 0.25, { f: 600, v: 0.14 * v }); },
    dig: (t, v) => { noise(t, 0.18, { f: j(1200, 0.3), to: 400, v: 0.16 * v, a: 0.02 }); tone(t, j(300, 0.2), 0.06, { v: 0.03 * v, type: 'triangle' }); },
    sweep: (t, v) => noise(t, 0.3, { f: j(3000, 0.2), to: 1800, v: 0.08 * v, a: 0.1, q: 0.7 }),
    fix: (t, v) => { for (let i = 0; i < 3; i++) { tone(t + i * 0.07, j(2200, 0.2), 0.04, { v: 0.04 * v, type: 'square' }); noise(t + i * 0.07, 0.03, { f: 4000, v: 0.08 * v }); } },
    work: (t, v) => { tone(t, [660, 880, 990, 1320][(rnd() * 4) | 0], 0.07, { v: 0.04 * v, type: 'triangle' }); noise(t, 0.04, { f: 2000, v: 0.05 * v }); },
    plant: (t, v) => noise(t, 0.2, { f: j(900, 0.3), v: 0.1 * v, a: 0.04, type: 'lowpass' }),
    lift: (t, v) => { noise(t, 0.15, { f: 800, to: 1600, v: 0.1 * v }); tone(t, 160, 0.1, { v: 0.1 * v, to: 220 }); },
    drop: (t, v) => { tone(t, 120, 0.15, { v: 0.18 * v, to: 60 }); noise(t, 0.2, { f: 700, v: 0.12 * v }); },
    pick: (t, v, k = 0) => { const f = 523 * 2 ** ([0, 2, 4, 7, 9, 12][k % 6] / 12); tone(t, f, 0.25, { v: 0.1 * v, type: 'triangle' }); tone(t + 0.06, f * 1.5, 0.3, { v: 0.07 * v }); },
    task: (t, v) => arp(t, [587, 880, 1175], 0.07, { v: 0.08 * v, type: 'triangle', dur: 0.5 }),
    done: (t, v) => { arp(t, [294, 440, 587, 740, 880], 0.08, { v: 0.08 * v, type: 'triangle', dur: 1.2 }); tone(t, 147, 1.4, { v: 0.12 * v, a: 0.05 }); },
    chapter: (t, v) => { arp(t, [147, 220, 294, 370, 440, 587, 740], 0.11, { v: 0.08 * v, type: 'triangle', dur: 2.2 }); [294, 370, 440].forEach((f) => tone(t + 0.7, f, 2.5, { v: 0.05 * v, a: 0.4, type: 'sawtooth', out: soft })); },
    fail: (t, v) => { arp(t, [392, 330, 262, 196], 0.16, { v: 0.09 * v, type: 'triangle', dur: 0.7 }); tone(t, 110, 1.2, { v: 0.15 * v, to: 55 }); },
    miss: (t, v) => { tone(t, 180, 0.16, { v: 0.08 * v, type: 'square', out: soft }); tone(t + 0.1, 150, 0.2, { v: 0.08 * v, type: 'square', out: soft }); },
    good: (t, v, k = 0) => { const f = 440 * 2 ** (Math.min(k, 12) / 12); tone(t, f, 0.2, { v: 0.1 * v, type: 'triangle' }); tone(t + 0.05, f * 2, 0.25, { v: 0.05 * v }); },
    warn: (t, v) => { for (let i = 0; i < 3; i++) tone(t + i * 0.18, 988, 0.1, { v: 0.06 * v, type: 'square', out: soft }); },
    alarm: (t, v) => tone(t, 1250, 0.18, { v: 0.05 * v, type: 'square', out: soft }),
    gust: (t, v) => noise(t, 1.6, { f: 300, to: 1400, v: 0.35 * v, a: 0.5, q: 0.6 }),
    bump: (t, v) => { tone(t, 70, 0.4, { v: 0.35 * v, to: 30 }); noise(t, 0.4, { f: 900, to: 200, v: 0.3 * v }); tone(t, 310, 0.3, { v: 0.05 * v, type: 'square', out: soft }); },
    boom: (t, v) => { tone(t, 90, 1.8, { v: 0.5 * v, to: 25 }); noise(t, 2.5, { f: 3000, to: 80, v: 0.6 * v, type: 'lowpass' }); },
    whoosh: (t, v) => noise(t, 0.8, { f: 200, to: 2500, v: 0.2 * v, a: 0.4 }),
    hiss: (t, v) => noise(t, 0.6, { f: 5000, type: 'highpass', v: 0.08 * v, a: 0.05 }),
    zap: (t, v) => { noise(t, 0.3, { f: 2500, to: 300, v: 0.3 * v }); tone(t, 200, 0.3, { v: 0.2 * v, to: 50 }); },
    clunk: (t, v) => { tone(t, 110, 0.3, { v: 0.3 * v, to: 60 }); tone(t, 523, 0.6, { v: 0.06 * v, type: 'triangle' }); tone(t + 0.02, 787, 0.5, { v: 0.04 * v }); },
    beep: (t, v) => tone(t, 880, 0.15, { v: 0.08 * v }),
    dot: (t, v) => tone(t, 700, 0.08, { v: 0.08 * v }),
    dash: (t, v) => tone(t, 700, 0.26, { v: 0.08 * v }),
    key: (t, v) => { noise(t, 0.02, { f: 3000, v: 0.1 * v }); tone(t, j(1200, 0.1), 0.04, { v: 0.04 * v, type: 'square', out: soft }); },
    radio: (t, v) => { tone(t, 2525, 0.12, { v: 0.025 * v }); noise(t, 0.25, { f: 1800, v: 0.04 * v }); },
    line: (t, v) => noise(t, 0.05, { f: 1500, v: 0.03 * v }),
    breath: (t, v) => { noise(t, 0.9, { f: 900, to: 1300, v: 0.035 * v, a: 0.5, q: 1.5 }); noise(t + 1.5, 1.1, { f: 1100, to: 600, v: 0.035 * v, a: 0.3, q: 1.5 }); },
    aid: (t, v) => arp(t, [660, 990, 1320, 1980], 0.06, { v: 0.06 * v, dur: 0.6 }),
    servo: (t, v) => tone(t, 200, 0.25, { v: 0.04 * v, to: 320, type: 'sawtooth', out: soft }),
  };
  const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 1800; soft.connect(out);
  const loop = (type, f, q = 1) => { const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = nb; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(out); s.start(0, rnd()); return { g: g.gain, f: fl.frequency }; };
  const hum = (type, f) => { const o = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = 400; g.gain.value = 0; o.connect(fl).connect(g).connect(out); o.start(); return { g: g.gain, f: o.frequency, cut: fl.frequency }; };
  return { play: (n, t = ctx.currentTime, v = 1, k = 0) => S[n]?.(t, v, k), names: Object.keys(S), loop, hum, tone, noise };
}
