import { audioSession } from '../../audio-session.js';
import { createSynth, scheduleBar, BPM, MIX } from './synth.js';

const BIG = new Set(['goal', 'finale', 'glow', 'star', 'together']);
const QUIET = new Set(['reach', 'hover', 'tick', 'trigger', 'windup', 'sipStart']);

export function createAudio(prefs) {
  let S = null, loops = null, ctx = null, bar = 0, nextBar = 0, energy = 0, timer = 0;
  const recent = new Map();
  const session = audioSession({
    gain: 0.9, muted: prefs.mute,
    connect(c, master) {
      ctx = c; S = createSynth(c, master); loops = S.loops();
      mix();
      nextBar = c.currentTime + 0.15;
      timer = setInterval(pump, 250); pump();
    },
  });
  function pump() {
    if (!S || ctx.state !== 'running') return;
    if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.05;
    while (nextBar < ctx.currentTime + 0.6) {
      if (prefs.music > 0 && !prefs.mute) scheduleBar(S, bar, nextBar, energy);
      bar++; nextBar += (60 / BPM) * 4;
    }
  }
  function mix() {
    session.mute(!!prefs.mute);
    if (!S) return;
    S.music.gain.setTargetAtTime((prefs.music / 100) * MIX.music, ctx.currentTime, 0.1);
    S.sfx.gain.setTargetAtTime((prefs.sfx / 100) * MIX.sfx, ctx.currentTime, 0.05);
    S.amb.gain.setTargetAtTime((prefs.sfx / 100) * MIX.amb, ctx.currentTime, 0.1);
  }
  return {
    mix,
    cue(type, e = {}, opts = {}) {
      if (!S || prefs.mute || !prefs.sfx || document.hidden) return;
      const now = ctx.currentTime, key = type + (opts.pan || 0);
      if (now - (recent.get(key) ?? -1) < (QUIET.has(type) ? 0.12 : 0.04)) return;
      recent.set(key, now);
      S.play(type, e, opts);
      if (BIG.has(type)) S.duckFor(now);
    },
    has: type => !!S?.has(type),
    loops(power, speed, beam) { if (loops) loops.set(power, speed, beam); },
    setEnergy(v) { energy = v; },
    setSlow(on) { if (S) S.rate = on ? 0.6 : 1; },
    get running() { return ctx?.state === 'running'; },
    stop() { clearInterval(timer); },
  };
}
