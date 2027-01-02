// A minimal Web Audio stand-in for node tests. It records what was started and rejects non-finite values.
import assert from 'node:assert/strict';

const fin = (...v) => { for (const x of v) assert.ok(Number.isFinite(x), `non-finite audio value ${x}`); };

class Param {
  constructor(v = 0) { this._v = v; }
  get value() { return this._v; }
  set value(v) { fin(v); this._v = v; }
  setValueAtTime(v, t) { fin(v, t); this._v = v; return this; }
  linearRampToValueAtTime(v, t) { fin(v, t); this._v = v; return this; }
  setTargetAtTime(v, t, c) { fin(v, t, c); assert.ok(c > 0); this._v = v; return this; }
  cancelScheduledValues(t) { fin(t); return this; }
}

export function fakeContext(rate = 8000) {
  const ctx = { currentTime: 0, sampleRate: rate, state: 'running', sources: [] };
  const node = (kind, o = {}) => ({ kind, out: [], connect(n) { assert.ok(n, 'connect to nothing'); this.out.push(n); return n; }, disconnect() { this.out = []; }, ...o });
  ctx.destination = node('out');
  ctx.createGain = () => node('gain', { gain: new Param(1) });
  ctx.createBiquadFilter = () => node('filter', { type: '', frequency: new Param(350), Q: new Param(1), gain: new Param(0) });
  ctx.createDynamicsCompressor = () => node('comp', { threshold: new Param(), knee: new Param(), ratio: new Param(), attack: new Param(), release: new Param() });
  ctx.createConvolver = () => node('conv', { buffer: null });
  ctx.createWaveShaper = () => node('shaper');
  ctx.createStereoPanner = () => node('pan', { pan: new Param(0) });
  ctx.createBuffer = (ch, len, sr) => { const d = Array.from({ length: ch }, () => new Float32Array(len)); return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: c => d[c] }; };
  ctx.decodeAudioData = (buf, ok) => { const b = { name: new TextDecoder().decode(buf), duration: 600 }; ok?.(b); return Promise.resolve(b); };
  ctx.createBufferSource = () => {
    const s = node('src', { buffer: null, loop: false, playbackRate: new Param(1), ended: false,
      start(t, off = 0, dur) { fin(t, off); assert.ok(this.buffer); assert.ok(off >= 0); this.t = t; this.off = off; this.dur = dur; this.end = dur == null ? Infinity : t + dur; ctx.sources.push(this); },
      stop(t = ctx.currentTime) { fin(t); this.end = Math.min(this.end, t); } });
    return s;
  };
  ctx.advance = sec => {
    ctx.currentTime += sec;
    for (const s of ctx.sources) if (!s.ended && s.end <= ctx.currentTime) { s.ended = true; s.onended?.(); }
  };
  ctx.live = () => ctx.sources.filter(s => !s.ended);
  return ctx;
}

// Every node reachable downstream of n.
export function downstream(n, seen = new Set()) { for (const o of n.out) if (!seen.has(o)) { seen.add(o); downstream(o, seen); } return seen; }
