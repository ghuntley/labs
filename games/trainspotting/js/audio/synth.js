// Plays the effects in assets/sfx. Works on a live or an offline context:
// fill `samples[name]` with decoded buffers, then play(name, t, v, r).
import { CUTS } from './tracks.js';
import { A } from './tuning.js';

export const decodeAudio = (c, b) => new Promise((ok, no) => { const r = c.decodeAudioData(b, ok, no); r?.catch?.(no); });

// A short room response for voices and effects.
export function impulse(c, sec = 1.2) {
  let s = 11; const rnd = () => { s = (s * 16807) % 2147483647; return s / 1073741823 - 1; };
  const len = Math.floor(c.sampleRate * sec), ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const a = ir.getChannelData(ch); let lo = 0;
    for (let i = 0; i < len; i++) { const u = i / len; lo += (rnd() - lo) * (0.6 - 0.5 * u); a[i] = lo * (1 - u) ** 3 * Math.min(1, i / (c.sampleRate * 0.01)); }
  }
  return ir;
}

// Effects that stay dry.
const DRY = new Set(['ui', 'back', 'next', 'deny', 'tick', 'count', 'good', 'bad', 'perfect', 'goal', 'fail', 'done', 'heartbeat', 'freeze', 'sting', 'static', 'breath', 'fanfare', 'ding', 'buzzerwrong']);

export class Synth {
  constructor(c, out) {
    this.c = c; this.out = out; this.samples = {}; this.turn = {};
    this.verb = c.createConvolver(); this.verb.buffer = impulse(c);
    this.send = c.createGain(); this.send.gain.value = A.sfxVerb; this.send.connect(this.verb).connect(out);
  }
  // Which variant plays next. The order is fixed so that offline mixes repeat.
  variant(name, n) {
    const k = this.turn[name] ?? (this.turn[name] = name.length % n);
    this.turn[name] = (k + 1 + (n > 3 ? (k * 7 + name.length) % 2 : 0)) % n;
    return k;
  }
  play(name, t = this.c.currentTime, v = 1, r = 1, pan = 0) {
    const b = this.samples[name], c = this.c;
    if (!(v > 0)) return null;
    t = Math.max(0, t); r = Math.min(4, Math.max(0.25, r || 1));
    const g = c.createGain(); g.gain.value = Math.min(v, 2) * A.sfxGain;
    let to = g;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); to = p; }
    to.connect(this.out); if (!DRY.has(name)) to.connect(this.send);
    if (!b) { // not loaded yet: a soft knock so that the action still answers
      const o = c.createOscillator(), e = c.createGain(); o.type = 'triangle';
      o.frequency.setValueAtTime(240 * r, t); o.frequency.exponentialRampToValueAtTime(150 * r, t + 0.07);
      e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(0.08, t + 0.005); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      o.connect(e).connect(g); o.start(t); o.stop(t + 0.1); return o;
    }
    const cuts = CUTS[name], s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = r; s.connect(g);
    if (cuts?.length) { const [at, len] = cuts[this.variant(name, cuts.length)]; s.start(t, Math.min(at, b.duration), len); } else s.start(t);
    return s;
  }
}
