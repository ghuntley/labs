import { audioSession } from '../../audio-session.js';
import { Synth, SONGS } from './synth.js';

const DUCK = { tech: 0.5, era: 0.6, capture: 0.5, victory: 0.8, awaken: 1, lance: 0.4, siege: 0.4 };
const GAP = { deliver: 0.18, belt: 0.03, laser: 0.09, boom: 0.15, ship: 0.5, place: 0.04, remove: 0.05, refuse: 0.15, click: 0.03 };

export function createAudio(prefs) {
  let ctx, syn, duck, hum, humF, song = null, want = 'title', step = 0, next = 0, heat = 0.3, level = 0;
  const last = {};
  const session = audioSession({ gain: 0.9, muted: !!prefs.mute, connect });

  function connect(c, out) {
    ctx = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    comp.connect(out);
    syn = new Synth(c, comp);
    duck = c.createGain(); syn.music.disconnect(); syn.music.connect(duck); duck.connect(syn.out); syn.music.connect(syn.mw);
    // factory hum follows how much machinery is working in view
    hum = c.createGain(); hum.gain.value = 0; humF = c.createBiquadFilter(); humF.type = 'lowpass'; humF.frequency.value = 220; humF.Q.value = 2;
    const n = c.createBufferSource(); n.buffer = syn.noise; n.loop = true; n.connect(humF);
    for (const f of [55, 82.6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = c.createGain(); g.gain.value = 0.12; o.connect(g); g.connect(humF); o.start(); }
    humF.connect(hum); hum.connect(syn.sfx); n.start();
    next = c.currentTime + 0.1;
    mix();
    setInterval(pump, 50);
  }
  function pump() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (next < now - 0.25) next = now + 0.05;
    while (next < now + 0.2) {
      if (want !== song && (song === null || want === null || step % 16 === 0 || (SONGS[want]?.drive && step % 4 === 0))) { song = want; step = 0; }
      if (song && prefs.music > 0 && !prefs.mute) syn.step(song, step, next, heat);
      next += 60 / (SONGS[song]?.bpm || 100) / 4; step++;
    }
  }
  function mix() {
    session.mute(!!prefs.mute);
    if (!syn) return;
    syn.music.gain.setTargetAtTime(prefs.music * 0.9, ctx.currentTime, 0.05);
    syn.sfx.gain.setTargetAtTime(prefs.sfx * 0.9, ctx.currentTime, 0.03);
  }
  return {
    mix,
    get ready() { return !!syn; },
    cue(name, o = {}) {
      if (!syn || prefs.mute || !prefs.sfx || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      if (last[name] && t - last[name] < (GAP[name] ?? 0.06)) return;
      last[name] = t;
      syn.fx(name, t + 0.005, o);
      const d = DUCK[name];
      if (d) {
        const hold = name === 'awaken' ? 6 : name === 'victory' || name === 'era' ? 3 : 0.8;
        duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(1 - d * 0.8, t, 0.05); duck.gain.setTargetAtTime(1, t + hold, 0.6);
      }
    },
    music(name, h = heat) { want = name; heat = h; },
    hum(v) {
      if (!syn || Math.abs(v - level) < 0.02) return;
      level = v; hum.gain.setTargetAtTime(v * 0.05, ctx.currentTime, 0.4); humF.frequency.setTargetAtTime(160 + v * 260, ctx.currentTime, 0.4);
    },
  };
}
export const silent = { mix() {}, cue() {}, music() {}, hum() {}, ready: false };
