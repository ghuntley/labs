// Every sound in the game is synthesized here. Works on a live or offline context.

export const mtof = m => 440 * 2 ** ((m - 69) / 12);
// F major pentatonic, shared by the score and the reward chimes.
export const SCALE = [65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89];
// Bus levels at full slider, and trims that lift the quiet foley over the score.
export const MIX = { music: 0.3, sfx: 1.5, amb: 0.8 };
export const TRIM = { ui: 1.6, back: 1.6, select: 2.5, reach: 2.5, grab: 3, lift: 2.5, place: 1.6, trigger: 2.5, button: 2.5, takeoff: 2, landed: 2, flip: 2.5,
  cooldown: 3, sipStart: 3, sip: 2, refill: 2, windup: 3.5, toss: 4, early: 4, drawerOpen: 2.5, drawerClose: 2.5, drawerDone: 1.5, switch: 1.5, starUp: 1.8, finale: 0.8, glow: 0.8 };

export function createSynth(ctx, dest) {
  const out = ctx.createGain(); out.gain.value = 1;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
  out.connect(comp).connect(dest);

  const sfx = ctx.createGain(), music = ctx.createGain(), duck = ctx.createGain(), amb = ctx.createGain();
  sfx.connect(out); music.connect(duck).connect(out); amb.connect(out);

  // small warm room
  const verb = ctx.createConvolver(), verbIn = ctx.createGain(), verbOut = ctx.createGain();
  const len = Math.floor(ctx.sampleRate * 2.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c); let lp = 0;
    for (let i = 0; i < len; i++) { const t = i / len; lp += ((rnd() * 2 - 1) - lp) * (0.5 - t * 0.42); d[i] = lp * (1 - t) ** 3.2; }
  }
  verb.buffer = ir; verbOut.gain.value = 0.5;
  verbIn.connect(verb).connect(verbOut).connect(out);
  const send = (from, amt) => { const g = ctx.createGain(); g.gain.value = amt; from.connect(g).connect(verbIn); };
  send(sfx, 0.22); send(duck, 0.35);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1; }

  const S = { ctx, out, sfx, music, duck, amb, verbIn, rate: 1, vary: 1 };

  // per-cue routing
  let bus = sfx, t0 = 0, vol = 1, pitch = 1;
  const env = (g, t, a, peak, d) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, peak * vol), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  };
  function tone(f, at, d, peak, { type = 'sine', to = 0, a = 0.003, glide = 0, lp = 0 } = {}) {
    const t = t0 + at / S.rate, k = 1 / S.rate, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f * pitch, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to * pitch, t + (glide || d) * k);
    env(g, t, a * k, peak, d * k);
    let n = o;
    if (lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; n = o.connect(fl); }
    n.connect(g).connect(bus);
    o.start(t); o.stop(t + (a + d) * k + 0.02);
  }
  function hiss(at, d, peak, { type = 'bandpass', f = 1000, to = 0, q = 1, a = 0.003 } = {}) {
    const t = t0 + at / S.rate, k = 1 / S.rate, s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; s.playbackRate.value = S.rate;
    fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f * pitch, t);
    if (to) fl.frequency.exponentialRampToValueAtTime(to * pitch, t + (a + d) * k);
    env(g, t, a * k, peak, d * k);
    s.connect(fl).connect(g).connect(bus);
    s.start(t, rnd() * 1.5); s.stop(t + (a + d) * k + 0.02);
  }
  const bell = (m, at, peak = 0.1, d = 0.9) => {
    const f = mtof(m);
    tone(f, at, d, peak, { a: 0.004 });
    tone(f * 2.0, at, d * 0.5, peak * 0.3);
    tone(f * 3.01, at, d * 0.22, peak * 0.12);
    tone(f * 4.2, at, 0.08, peak * 0.08);
  };
  const marimba = (m, at, peak = 0.14) => { const f = mtof(m); tone(f, at, 0.35, peak, { a: 0.002 }); tone(f * 4, at, 0.05, peak * 0.25); };
  const note = i => SCALE[Math.max(0, Math.min(SCALE.length - 1, i))];
  const knock = (f, at, peak, d = 0.08) => { tone(f, at, d, peak, { to: f * 0.6, a: 0.001 }); hiss(at, d * 0.5, peak * 0.7, { f: f * 5, q: 2, a: 0.001 }); };
  const click = (at, peak, f = 3200) => { hiss(at, 0.012, peak, { f, q: 3, a: 0.0008 }); tone(f * 0.4, at, 0.015, peak * 0.25, { a: 0.001 }); };
  const cloth = (at, d, peak) => hiss(at, d, peak, { f: 900, to: 1800, q: 0.7, a: d * 0.5 });

  const CUES = {
    ui: () => marimba(81, 0, 0.05),
    back: () => marimba(74, 0, 0.05),
    hover: () => tone(1400, 0, 0.03, 0.012),
    select: () => { cloth(0, 0.12, 0.05); tone(520, 0, 0.06, 0.03, { to: 640 }); },
    reach: () => cloth(0, 0.22, 0.045),
    refuse: () => { tone(190, 0, 0.09, 0.08, { type: 'triangle', to: 160 }); tone(160, 0.1, 0.12, 0.07, { type: 'triangle', to: 130 }); },
    grab: e => {
      hiss(0, 0.05, 0.09, { f: 1400, q: 1.2 });
      if (e.obj === 'pad') { click(0.01, 0.08, 2200); click(0.07, 0.06, 2600); knock(240, 0, 0.05); }
      if (e.obj === 'mug') { tone(1850, 0, 0.12, 0.02); tone(2740, 0.005, 0.08, 0.012); }
      if (e.obj === 'ball') hiss(0, 0.08, 0.08, { f: 600, type: 'lowpass' });
      if (e.obj === 'drawer') { tone(1250, 0, 0.1, 0.025); tone(3100, 0, 0.05, 0.012); }
    },
    lift: e => {
      cloth(0, 0.2, 0.04);
      if (e.obj === 'mug') hiss(0, 0.06, 0.06, { f: 2500, q: 1 });
      if (e.obj === 'pad') knock(180, 0, 0.05);
    },
    place: e => {
      if (e.obj === 'pad') { knock(150, 0, 0.2, 0.1); click(0.004, 0.12, 1800); knock(210, 0.035, 0.08, 0.06); click(0.04, 0.06, 2400); }
      if (e.obj === 'mug') { knock(190, 0, 0.2, 0.1); tone(1320, 0, 0.18, 0.035); tone(2210, 0, 0.12, 0.02); tone(3480, 0, 0.06, 0.012); }
      if (e.obj === 'ball') { knock(260, 0, e.soft ? 0.08 : 0.14, 0.09); tone(420, 0, 0.12, 0.04); }
    },
    power: () => { [65, 72, 77, 81].forEach((m, i) => bell(m, i * 0.06, 0.05, 0.7)); hiss(0, 0.3, 0.03, { f: 2000, to: 6000, a: 0.1 }); },
    unpower: () => [77, 72, 65].forEach((m, i) => bell(m, i * 0.06, 0.035, 0.4)),
    trigger: () => { click(0, 0.07, 1600); knock(320, 0, 0.04, 0.04); },
    button: () => { click(0, 0.13, 2800); click(0.07, 0.06, 3600); knock(500, 0, 0.03, 0.03); },
    takeoff: () => { tone(90, 0, 0.7, 0.03, { type: 'sawtooth', to: 260, a: 0.2, lp: 900 }); hiss(0, 0.6, 0.04, { f: 400, to: 1600, a: 0.3 }); },
    landed: () => { knock(300, 0, 0.06, 0.05); click(0, 0.05, 2000); },
    ring: e => { const i = 3 + ((e.n || 0) % 4); bell(note(i), 0, 0.1); bell(note(i + 2), 0.07, 0.09); bell(note(i + 4), 0.14, 0.07, 1.2); hiss(0, 0.35, 0.05, { f: 800, to: 5000, a: 0.05 }); },
    spark: e => { const i = 4 + ((e.n || 0) % 6); bell(note(i), 0, 0.08, 0.6); tone(mtof(note(i)) * 0.5, 0, 0.08, 0.03, { to: mtof(note(i)) }); },
    flip: () => { hiss(0, 0.4, 0.09, { f: 500, to: 2400, q: 2, a: 0.15 }); tone(300, 0, 0.4, 0.03, { type: 'triangle', to: 900, a: 0.1 }); },
    pulse: () => { tone(900, 0, 0.5, 0.08, { to: 120 }); tone(120, 0, 0.4, 0.12, { to: 50 }); hiss(0, 0.5, 0.06, { f: 4000, to: 300 }); },
    cooldown: () => click(0, 0.05, 900),
    sipStart: () => cloth(0, 0.3, 0.03),
    sip: () => {
      for (let i = 0; i < 7; i++) hiss(i * 0.045 + rnd() * 0.02, 0.05, 0.07, { f: 1200 + rnd() * 1600, to: 2600, q: 6, a: 0.01 });
      for (let i = 0; i < 2; i++) tone(170, 0.42 + i * 0.26, 0.09, 0.09, { to: 320, a: 0.01 });
    },
    refill: () => { for (let i = 0; i < 12; i++) tone(300 + i * 35 + rnd() * 60, i * 0.05, 0.05, 0.04, { to: 500 + i * 40, a: 0.005 }); hiss(0, 0.6, 0.03, { f: 1500, a: 0.1 }); },
    windup: () => cloth(0, 0.1, 0.03),
    toss: () => { hiss(0, 0.2, 0.08, { f: 500, to: 1500, q: 1.5, a: 0.05 }); },
    early: () => click(0, 0.06, 1200),
    catch: e => {
      hiss(0, 0.06, 0.22, { f: 1100, q: 0.8, a: 0.001 }); tone(140, 0, 0.1, 0.2, { to: 80, a: 0.002 });
      const i = Math.min(8, (e.streak || 1) - 1);
      marimba(note(i), 0.01, 0.1);
      if (e.grade === 'perfect') { bell(note(i + 2), 0.03, 0.07, 0.8); bell(note(Math.min(10, i + 5)), 0.09, 0.05, 0.8); }
    },
    miss: () => { hiss(0, 0.05, 0.12, { f: 1500 }); marimba(67, 0.05, 0.08); marimba(62, 0.17, 0.08); },
    bounce: e => { const k = Math.min(1, (e.speed || 1) / 2); knock(170, 0, 0.22 * k + 0.04, 0.1); tone(330, 0, 0.08, 0.04 * k); },
    drawerOpen: () => { knock(200, 0, 0.08); hiss(0.06, 0.45, 0.12, { f: 500, to: 900, q: 1.5, a: 0.15 }); hiss(0.06, 0.4, 0.05, { f: 2200, q: 1, a: 0.15 }); },
    drawerClose: () => { hiss(0, 0.4, 0.12, { f: 900, to: 500, q: 1.5, a: 0.2 }); },
    drawerDone: e => {
      knock(130, 0, e.open ? 0.14 : 0.26, 0.12); knock(280, 0.01, 0.06);
      click(0.03, 0.06, 2500); click(0.07, 0.05, 3000);
      if (e.open) [84, 88, 89, 93].forEach((m, i) => bell(m, 0.1 + i * 0.07, 0.035, 1));
    },
    switch: e => {
      click(0, 0.25, 2400); knock(420, 0, 0.12, 0.04); click(0.018, 0.15, 1500);
      if (e.on) { tone(mtof(53), 0.02, 0.8, 0.05, { a: 0.08 }); tone(mtof(65), 0.02, 0.6, 0.03, { a: 0.1 }); }
    },
    wave: () => { cloth(0.1, 0.3, 0.05); marimba(72, 0.2, 0.07); marimba(77, 0.32, 0.07); },
    cheer: () => { marimba(77, 0.3, 0.09); marimba(81, 0.38, 0.09); },
    goal: () => { [72, 77, 81].forEach((m, i) => bell(m, i * 0.08, 0.08, 1.1)); tone(mtof(53), 0, 0.6, 0.08); },
    together: () => { bell(77, 0, 0.08); bell(81, 0, 0.07); bell(84, 0.1, 0.08, 1.2); bell(89, 0.2, 0.05, 1.2); },
    star: () => { for (let i = 0; i < 7; i++) bell(note(3 + i), i * 0.05, 0.06, 1); hiss(0, 0.8, 0.04, { f: 6000, type: 'highpass', a: 0.05 }); },
    starUp: () => { bell(89, 0, 0.03, 1.2); bell(86, 0.15, 0.03, 1.2); },
    glow: () => { [53, 60, 65, 69, 72, 76, 79].forEach((m, i) => { tone(mtof(m), i * 0.05, 2.4, 0.05, { a: 0.3, type: 'triangle', lp: 1800 }); }); for (let i = 0; i < 8; i++) bell(note(i + 2), 0.2 + i * 0.09, 0.05, 1.4); },
    finale: () => { [65, 69, 72, 77].forEach((m, i) => bell(m, i * 0.11, 0.09, 1.2)); [53, 65, 69, 72, 76, 81].forEach(m => bell(m, 0.5, 0.06, 2.4)); tone(mtof(41), 0.5, 1.6, 0.14); },
    join: () => { marimba(69, 0, 0.07); marimba(76, 0.1, 0.07); },
    leave: () => { marimba(76, 0, 0.05); marimba(69, 0.1, 0.05); },
    slowOn: () => { tone(600, 0, 0.5, 0.08, { to: 90 }); hiss(0, 0.5, 0.06, { f: 3000, to: 200 }); },
    slowOff: () => { tone(120, 0, 0.35, 0.07, { to: 600 }); hiss(0, 0.35, 0.05, { f: 300, to: 3000 }); },
    tick: () => tone(1800, 0, 0.02, 0.015),
  };
  const FIXED = new Set(['goal', 'finale', 'glow', 'star', 'together', 'ring', 'spark', 'power', 'unpower', 'catch']);

  S.has = type => type in CUES; S.cues = Object.keys(CUES);
  S.play = (type, e = {}, { at = ctx.currentTime, gain = 1, pan = 0 } = {}) => {
    const fn = CUES[type]; if (!fn) return;
    t0 = Math.max(at, ctx.currentTime); vol = gain * (TRIM[type] ?? 1);
    pitch = FIXED.has(type) ? 1 : 1 + (rnd() - 0.5) * 0.12 * S.vary;
    if (S.rate < 1) pitch *= 0.55 + 0.45 * S.rate;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(sfx); bus = p; } else bus = sfx;
    fn(e);
    bus = sfx;
  };
  S.duckFor = (at = ctx.currentTime, depth = 0.55, hold = 0.4) => {
    duck.gain.setTargetAtTime(depth, at, 0.03); duck.gain.setTargetAtTime(1, at + hold, 0.3);
  };

  // ---- continuous layers
  S.loops = () => {
    const mk = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
    const hum = ctx.createGain(); hum.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 2;
    const o1 = mk('sawtooth', 210), o2 = mk('sawtooth', 213.5), o3 = mk('triangle', 420);
    const g3 = ctx.createGain(); g3.gain.value = 0.3;
    o1.connect(lp); o2.connect(lp); o3.connect(g3).connect(lp); lp.connect(hum).connect(sfx);
    const air = ctx.createBufferSource(); air.buffer = noise; air.loop = true; air.start();
    const af = ctx.createBiquadFilter(); af.type = 'bandpass'; af.frequency.value = 1800; af.Q.value = 0.8;
    const ag = ctx.createGain(); ag.gain.value = 0.8; air.connect(af).connect(ag).connect(hum);

    const beam = ctx.createGain(); beam.gain.value = 0;
    const b1 = mk('sine', mtof(77)), b2 = mk('sine', mtof(84)), lfo = mk('sine', 11), lg = ctx.createGain(); lg.gain.value = 14;
    lfo.connect(lg); lg.connect(b1.frequency); lg.connect(b2.frequency);
    b1.connect(beam); b2.connect(beam); beam.connect(sfx);

    // room tone: a faint evening hush
    const room = ctx.createBufferSource(); room.buffer = noise; room.loop = true; room.playbackRate.value = 0.5; room.start(0, 0.7);
    const rf = ctx.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 320;
    const rg = ctx.createGain(); rg.gain.value = 0.05; room.connect(rf).connect(rg).connect(amb);

    return {
      set(power, speed, beamOn, at = ctx.currentTime) {
        const f = (190 + speed * 90) * (0.5 + 0.5 * S.rate) * (0.6 + 0.4 * power);
        hum.gain.setTargetAtTime(power * 0.012, at, 0.08);
        o1.frequency.setTargetAtTime(f, at, 0.1); o2.frequency.setTargetAtTime(f * 1.017, at, 0.1); o3.frequency.setTargetAtTime(f * 2, at, 0.1);
        beam.gain.setTargetAtTime(beamOn * 0.008, at, 0.04);
      },
    };
  };

  // ---- instruments for the score
  S.inst = {
    keys(m, t, d, v, to = music) { // soft electric piano
      const f = mtof(m), c = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
      c.frequency.value = f; mod.frequency.value = f;
      mg.gain.setValueAtTime(f * 1.3 * (0.5 + v * 4), t); mg.gain.exponentialRampToValueAtTime(f * 0.08, t + 0.6);
      mod.connect(mg).connect(c.frequency);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.008);
      g.gain.exponentialRampToValueAtTime(v * 0.35, t + 0.8); g.gain.setTargetAtTime(0.0001, t + d, 0.25);
      c.connect(g).connect(to); c.start(t); mod.start(t); c.stop(t + d + 1.4); mod.stop(t + d + 1.4);
    },
    bass(m, t, d, v, to = music) {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
      o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = o2.frequency.value = mtof(m);
      fl.type = 'lowpass'; fl.frequency.value = 500;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.setTargetAtTime(v * 0.5, t + 0.05, 0.3); g.gain.setTargetAtTime(0.0001, t + d, 0.06);
      o.connect(fl); o2.connect(fl); fl.connect(g).connect(to);
      o.start(t); o2.start(t); o.stop(t + d + 0.4); o2.stop(t + d + 0.4);
    },
    pad(m, t, d, v, to = music) {
      const g = ctx.createGain(), fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 900;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + Math.min(1, d * 0.4)); g.gain.setTargetAtTime(0.0001, t + d * 0.8, d * 0.2);
      fl.connect(g).connect(to);
      for (const det of [-7, 7]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; o.connect(fl); o.start(t); o.stop(t + d * 1.8 + 0.2); }
    },
    pluck(m, t, v, to = music, d = 0.5) {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain();
      o.frequency.value = mtof(m); o2.frequency.value = mtof(m) * 3;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      g2.gain.setValueAtTime(0.25, t); g2.gain.exponentialRampToValueAtTime(0.001, t + d * 0.3);
      o.connect(g); o2.connect(g2).connect(g); g.connect(to);
      o.start(t); o2.start(t); o.stop(t + d + 0.02); o2.stop(t + d + 0.02);
    },
    kick(t, v, to = music) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g).connect(to); o.start(t); o.stop(t + 0.32);
    },
    drum(t, v, kind = 'hat', to = music) {
      const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
      const [type, f, d] = { hat: ['highpass', 7000, 0.04], open: ['highpass', 6000, 0.22], snare: ['bandpass', 1900, 0.16], rim: ['bandpass', 2600, 0.03], shaker: ['bandpass', 5500, 0.07], crash: ['highpass', 4000, 1.6] }[kind];
      s.buffer = noise; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = kind === 'rim' ? 4 : 0.8;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + (kind === 'shaker' ? 0.015 : 0.002)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      s.connect(fl).connect(g).connect(to); s.start(t, rnd()); s.stop(t + d + 0.02);
      if (kind === 'snare') { const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.08); og.gain.setValueAtTime(v * 0.6, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.1); o.connect(og).connect(to); o.start(t); o.stop(t + 0.12); }
    },
  };
  return S;
}

// ---------------------------------------------------------------- score
// "Dusk at the table": an unhurried eight-bar loop in F.
export const BPM = 84;
export const CHORDS = [
  { root: 41, keys: [57, 60, 64, 67] }, // Fmaj9
  { root: 45, keys: [55, 60, 64, 67] }, // Am7
  { root: 46, keys: [57, 62, 65, 69] }, // Bbmaj7
  { root: 48, keys: [55, 58, 62, 65] }, // C9sus
  { root: 38, keys: [57, 60, 65, 64] }, // Dm9
  { root: 43, keys: [58, 62, 65, 69] }, // Gm9
  { root: 46, keys: [57, 60, 62, 65] }, // Bbmaj9
  { root: 48, keys: [58, 62, 64, 69] }, // C13
];
export const MELODY = [
  [[0.5, 72], [1.5, 76], [2.5, 77]], [[1, 76], [2, 72]], [[0.5, 74], [1.5, 77], [3, 81]], [[1, 79], [2.5, 77]],
  [[0.5, 77], [1.5, 76], [2, 72]], [[1, 74], [2.5, 70]], [[0.5, 72], [1.5, 74], [2.5, 77]], [[1, 76], [3, 79]],
];

/** Schedule bar `n` at time t. energy 0 = calm, 1 = flying. */
export function scheduleBar(S, n, t, energy = 0) {
  const b = 60 / BPM, i = n % 8, ch = CHORDS[i], I = S.inst, phrase = Math.floor(n / 8) % 4;
  const sw = x => t + (Math.floor(x) + (x % 1 ? 0.58 : 0)) * b;
  ch.keys.forEach((m, k) => I.keys(m, t + k * 0.018, b * 2.2, 0.05));
  ch.keys.slice(1).forEach((m, k) => I.keys(m, sw(2.5) + k * 0.012, b * 1.2, 0.032));
  I.pad(ch.keys[0], t, b * 4, 0.012); I.pad(ch.keys[2], t, b * 4, 0.01);
  I.bass(ch.root, t, b * 1.8, 0.16); I.bass(ch.root + (i % 2 ? 7 : 12), sw(2.5), b * 0.9, 0.11);
  if (energy > 0.3) I.bass(ch.root, sw(3.5), b * 0.4, 0.09);
  I.kick(t, 0.2); I.kick(sw(2.5), 0.14);
  I.drum(t + b, 0.07, energy > 0.3 ? 'snare' : 'rim'); I.drum(t + 3 * b, 0.07, energy > 0.3 ? 'snare' : 'rim');
  for (let k = 0; k < 8; k++) I.drum(sw(k / 2), (k % 2 ? 0.018 : 0.028) * (1 + energy), energy > 0.3 ? 'hat' : 'shaker');
  if (phrase !== 3 || energy > 0.3) for (const [x, m] of MELODY[i]) I.pluck(m + (phrase === 2 ? 12 : 0), sw(x), phrase === 2 ? 0.03 : 0.05, S.music, 0.9);
  if (energy > 0.3) for (let k = 0; k < 8; k++) I.pluck(ch.keys[[0, 2, 1, 3, 2, 3, 1, 2][k]] + 12, sw(k / 2), 0.022 * energy, S.music, 0.3);
}
