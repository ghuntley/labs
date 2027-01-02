// Score, ambience and sound effects. The app owns the context and the three buses.
import { Synth } from './synth.js';

export class Sound {
  // buses: { music, sfx, amb } are GainNodes.
  constructor(ctx, buses) { this.c = ctx; this.b = buses; this.syn = new Synth(ctx, buses.sfx); this.last = {}; this.loops = new Map(); }
  async load(ch) {}
  // o: { vol, rate, pan (-1..1), dist }
  sfx(name, o = {}) {
    const t = this.c.currentTime; if (t - (this.last[name] ?? -1) < 0.04) return; this.last[name] = t;
    const v = (o.vol ?? 1) / (1 + (o.dist || 0) / 25); if (v < 0.03) return;
    this.syn.play(name, t, v, o.rate ?? 1);
  }
  // A held sound, e.g. an engine. Returns { set(vol, rate), stop() }.
  loop(name, o = {}) { return { set() {}, stop() {} }; }
  music(id, o = {}) { this.track = id; }
  ambience(id) { this.amb = id; }
  // 0..1, how heated the action is.
  intensity(k) { this.heat = k; }
  // Every simulation event, for anything the soundscape wants to follow.
  event(e, g) {}
  update(dt, g) {}
  pause(on) {}
  stop() { this.music('none'); this.ambience('none'); }
}

// Render a cue sheet offline for trailers: [{ t, sfx, vol, rate } | { t, music } | { t, amb }]. Resolves to an AudioBuffer.
export async function renderOffline(cues, secs, rate = 48000) {
  const c = new OfflineAudioContext(2, Math.ceil(secs * rate), rate), s = new Synth(c, c.destination);
  for (const q of cues) if (q.sfx) s.play(q.sfx, q.t, q.vol ?? 1, q.rate ?? 1);
  return c.startRendering();
}
