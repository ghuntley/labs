import { audioSession } from '../../audio-session.js';
import { Synth, SONGS } from './synth.js';

export function createAudio(prefs) {
  let ctx, syn, duck, level, master, timer;
  let song = 'prep', want = 'prep', step = 0, next = 0, heat = 0.3;
  const last = {};
  let loops = null, amb = { fire: 0, wind: 0, engine: -1, siren: 0, skid: 0 };
  let birdAt = 8;

  const session = audioSession({ gain: 1, muted: prefs.mute, connect });

  function loopNoise(type, f, q) {
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = syn.noise; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0;
    s.connect(fl); fl.connect(g); g.connect(syn.sfx); s.start(0, Math.random());
    return { g: g.gain, f: fl.frequency };
  }
  function connect(c, out) {
    ctx = c;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    comp.connect(out);
    master = c.createGain(); master.connect(comp);
    syn = new Synth(c, master);
    duck = c.createGain(); level = c.createGain();
    syn.music.disconnect(); syn.music.connect(level); level.connect(duck); duck.connect(master); syn.music.connect(syn.mwet);
    // crackle buffer
    const len = c.sampleRate * 3, cb = c.createBuffer(1, len, c.sampleRate), d = cb.getChannelData(0);
    for (let i = 0; i < 260; i++) {
      const at = (Math.random() * (len - 2000)) | 0, amp = Math.random() ** 2, n = 80 + Math.random() * 600;
      for (let k = 0; k < n; k++) d[at + k] += (Math.random() * 2 - 1) * amp * (1 - k / n) ** 2;
    }
    const cs = c.createBufferSource(), cg = c.createGain(), cf = c.createBiquadFilter();
    cs.buffer = cb; cs.loop = true; cg.gain.value = 0; cf.type = 'highpass'; cf.frequency.value = 900;
    cs.connect(cf); cf.connect(cg); cg.connect(syn.sfx); cs.start();
    const eng = c.createOscillator(), eng2 = c.createOscillator(), ef = c.createBiquadFilter(), eg = c.createGain();
    eng.type = 'sawtooth'; eng2.type = 'square'; ef.type = 'lowpass'; ef.frequency.value = 500; eg.gain.value = 0;
    eng.connect(ef); eng2.connect(ef); ef.connect(eg); eg.connect(syn.sfx); eng.start(); eng2.start();
    const sir = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), sg = c.createGain(), sf = c.createBiquadFilter();
    sir.type = 'triangle'; sir.frequency.value = 900; lfo.frequency.value = 0.7; lg.gain.value = 280; sg.gain.value = 0;
    sf.type = 'lowpass'; sf.frequency.value = 2000;
    lfo.connect(lg); lg.connect(sir.frequency); sir.connect(sf); sf.connect(sg); sg.connect(syn.sfx); sir.start(); lfo.start();
    loops = { crackle: cg.gain, roar: loopNoise('lowpass', 260, 0.7), wind: loopNoise('bandpass', 500, 1.2), skid: loopNoise('bandpass', 1100, 6), eng, eng2, ef, eg: eg.gain, sg: sg.gain };
    next = c.currentTime + 0.1;
    mix();
    timer = setInterval(pump, 40);
  }

  function pump() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (next < now - 0.2) next = now + 0.05;
    while (next < now + 0.16) {
      if (want !== song && (step % 4 === 0 || want === 'chase' || song === 'chase' || !song)) { song = want; step = song === 'chase' ? 64 : 0; }
      if (step % 8 === 0) level.gain.setTargetAtTime(song === 'prep' ? 2.1 : song === 'fire' ? 1.5 - heat * 0.5 : 1, next, 0.2);
      if (song && prefs.music > 0 && !prefs.mute) syn.stepNote(song, step, next, heat);
      next += 60 / (SONGS[song]?.bpm || 100) / 4;
      step++;
    }
    if (song === 'prep' && now > birdAt) {
      birdAt = now + 9 + Math.random() * 14;
      if (prefs.sfx > 0) syn.fx(Math.random() < 0.4 ? 'kookaburra' : 'magpie', now + 0.05, { pan: Math.random() * 1.4 - 0.7, vol: 0.8 });
    }
  }

  function mix() {
    session.mute(!!prefs.mute);
    if (!syn) return;
    const t = ctx.currentTime;
    syn.music.gain.setTargetAtTime(prefs.music * 1.3, t, 0.05);
    syn.sfx.gain.setTargetAtTime(prefs.sfx * 1.3, t, 0.03);
  }

  const DUCK = { drop: 1, passed: 1, failed: 1, fanfare: 1, dayEnd: 1, ignite: 0.5, wind: 0.6, thunder: 1 };
  function cue(name, o = {}) {
    if (!syn || prefs.mute || !prefs.sfx || document.hidden) return;
    const t = ctx.currentTime;
    const gap = o.gap ?? 0.05;
    if (last[name] && t - last[name] < gap) return;
    last[name] = t;
    syn.fx(name, t + 0.005, o);
    if (DUCK[name]) {
      duck.gain.cancelScheduledValues(t);
      duck.gain.setTargetAtTime(1 - 0.45 * DUCK[name], t, 0.03);
      duck.gain.setTargetAtTime(1, t + (name === 'passed' || name === 'fanfare' ? 2.2 : 0.4), 0.4);
    }
  }
  function ambience(a) {
    Object.assign(amb, a);
    if (!loops) return;
    const t = ctx.currentTime, set = (p, v, k = 0.15) => p.setTargetAtTime(v, t, k);
    set(loops.crackle, amb.fire * 0.5);
    set(loops.roar.g, amb.fire * 0.5);
    set(loops.wind.g, amb.wind * 0.07, 0.5);
    set(loops.wind.f, 350 + amb.wind * 500, 0.5);
    const on = amb.engine >= 0;
    set(loops.eg, on ? 0.07 : 0, 0.08);
    if (on) {
      // fake gearbox
      const sp = amb.engine * 5, gear = Math.min(4, Math.floor(sp)), rev = sp - gear;
      const f = 45 + gear * 9 + rev * 55;
      set(loops.eng.frequency, f, 0.05); set(loops.eng2.frequency, f / 2, 0.05); set(loops.ef.frequency, 300 + rev * 700 + gear * 100, 0.05);
    }
    set(loops.sg, amb.siren * 0.022, 0.2);
    set(loops.skid.g, amb.skid * 0.08, 0.05);
  }
  return {
    cue, mix, ambience,
    music(name, h = heat) { want = name; heat = h; },
    get ready() { return !!syn; },
    stop() { clearInterval(timer); },
  };
}
export const silentAudio = { cue() {}, mix() {}, ambience() {}, music() {}, ready: false };
