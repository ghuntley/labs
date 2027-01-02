// Faces: expression, blinks, darting eyes and lips.
import { clamp, damp } from '../core/util.js';
import { SHAPES, visemes, readLips } from './feel.js';
import { A } from './tune.js';

const LIPS = ['aa', 'oo', 'ee', 'ff', 'mm', 'ch'];
// What stands in when a simpler face lacks a shape.
const INSTEAD = { grin: ['smile', 0.6], pout: ['oo', 0.8], brow: ['wide', 0.5], squint: ['blink', 0.4], ch: ['ee', 0.6], ff: ['ee', 0.5], jaw: ['aa', 1], smirk: ['smile', 0.5], sneer: ['frown', 0.6] };

// Shapes authored stronger than most moods want.
const TRIM = { grin: 0.55, jaw: 0.8, frown: 0.8, smile: 0.92 };
// Shapes that pull on the same features share a budget, so that stacked feelings stay on the face.
const SHARE = [[['smile', 'smirk', 'grin'], 1.15], [['frown', 'sneer', 'squint', 'sad'], 1.35], [['wide', 'brow'], 1.4]];

export class Face {
  constructor(def, out, rnd) {
    this.at = def.face?.at || {}; this.W = out; this.rnd = rnd; this.gain = def.meta?.faceGain || 1;
    this.open = 0; this.stress = 0; this.beat = 0; this.close = 0; this.tone = [0, 0, 0];
    this.blinkT = 1 + rnd() * A.blinkEveryS; this.twice = false;
    this.cur = {}; this.lips = {}; this.want = {}; this.read = { open: 0, tone: [0, 0, 0], close: 0 };
    this.gx = 0; this.gy = 0; this.tx = 0; this.ty = 0; this.gT = 0; this.prev = 0;
  }
  // s: { talk, mouth, tone, mood, k, over, rest, lookErr, pitch, shut, up, tongue, snap }
  update(dt, s) {
    const R = this.rnd, b = s.mood?.b || {};
    // ---- lips
    let want = 0, close = 0, tone = s.tone;
    if (s.talk) {
      if (s.lips) { want = Math.min(1, s.lips.open * 1.15); close = s.lips.w.mm; }
      else if (s.mouth === undefined || s.mouth === null) { const r = readLips(s.talk.text || s.talk.L?.text, s.talk.t || 0, s.talk.dur || 1e9, this.read); want = r.open; tone = r.tone; close = r.close; }
      else { want = s.mouth; close = want < 0.08 && this.stress > 0.12 ? 1 : 0; }
      want *= s.mood ? s.mood.open : 1;
    }
    for (let i = 0; i < 3; i++) this.tone[i] = damp(this.tone[i], tone && s.talk ? tone[i] : 0, A.tonePerS, dt);
    this.open = damp(this.open, want, want > this.open ? A.mouthOpenPerS : A.mouthClosePerS, dt);
    this.close = damp(this.close, close, 30, dt);
    this.stress = damp(this.stress, want, 4, dt);
    const kick = Math.max(0, this.open - this.stress);
    if (s.lips && s.talk) this.beat = damp(this.beat, s.lips.emph, 12, dt);
    else this.beat = damp(this.beat, clamp(kick * 2.5, 0, 1), kick * 2.5 > this.beat ? 14 : 3, dt);
    if (!this.W) return;

    // ---- expression
    const k = (s.mood ? s.mood.k : 0) * (s.k ?? 1) * A.feelK, W = this.want, rate = s.snap ? 1e3 : A.feelPerS;
    for (const n of SHAPES) W[n] = 0;
    W.aa = W.oo = W.ee = W.mm = 0;
    if (s.rest) for (const n in s.rest) W[n] = s.rest[n] * (s.mood ? 0.4 : 1);
    if (s.mood) for (const n in s.mood.face) W[n] = Math.max(W[n] || 0, s.mood.face[n] * k);
    let over = 0;
    if (s.over) { for (const n in s.over) over = Math.max(over, s.over[n]); if (over > 0) { for (const n in W) W[n] *= 1 - Math.min(0.8, over); for (const n in s.over) W[n] = Math.max(W[n] || 0, s.over[n]); } }
    // speech loosens held mouth shapes
    const talkK = s.talk ? 1 : 0; this.tk = damp(this.tk || 0, talkK, 8, dt);
    W.jaw *= 1 - this.tk * 0.7; W.pout *= 1 - this.tk * 0.8; W.grin *= 1 - this.tk * 0.4; W.mm *= 1 - this.tk; W.smile *= 1 - this.tk * 0.25;
    if (!s.over?.aa) { W.aa *= 1 - this.tk; W.oo *= 1 - this.tk; W.ee *= 1 - this.tk; }
    W.brow += this.beat * 0.45 * (1 - Math.min(1, W.frown));
    if (s.tongue > 0.1) W.aa = Math.max(W.aa, 0.45 * s.tongue);

    // ---- blinks
    this.blinkT -= dt * (b.blink || 1);
    if (this.blinkT < -A.blinkS) { if (!this.twice && R() < 0.15) { this.twice = true; this.blinkT = 0.08; } else { this.twice = false; this.blinkT = A.blinkEveryS * (0.5 + R()); } }
    if (Math.abs(s.lookErr || 0) > 0.5 && this.blinkT > 0.3 && R() < dt * 6) this.blinkT = 0;
    const shut = s.shut ? 1 : this.blinkT < 0 ? Math.sin(Math.min(1, -this.blinkT / A.blinkS) * Math.PI) : 0;

    // ---- eyes
    this.gT -= dt * (b.dart || 1);
    if (this.gT < 0) {
      this.gT = 0.5 + R() * 2.2; const wide = (b.dart || 1) > 1.4 ? 1.6 : s.talk || s.hear ? 0.5 : 1;
      this.tx = R() < 0.35 ? 0 : (R() - 0.5) * 0.9 * wide; this.ty = (R() - 0.5) * 0.5 * wide;
    }
    const gx = clamp(this.tx + (s.lookErr || 0) * 2.5, -1, 1), gy = clamp(this.ty + (s.up || b.up || 0) - (s.pitchErr || 0) * 2, -1, 1);
    this.gx = damp(this.gx, s.shut ? 0 : gx, A.dartPerS, dt); this.gy = damp(this.gy, s.shut ? 0 : gy, A.dartPerS, dt);

    if (this.at.grin !== undefined) for (const [names, max] of SHARE) {
      let sum = 0; for (const n of names) sum += Math.min(1.25, W[n]);
      if (sum > max) for (const n of names) W[n] = Math.min(1.25, W[n]) * max / sum;
    }
    const L = visemes(this.open * A.mouthK, this.tone, this.lips, this.close);
    if (s.lips && s.talk) { // shapes aligned to the recording
      const C = s.lips.coarse, g = A.mouthK * (s.mood ? s.mood.open : 1), amp = 0.45 + 0.75 * Math.min(1, this.open * 1.4);
      for (const n of ['aa', 'oo', 'ee']) L[n] = Math.min(1.1, (C[n] || 0) * g * amp);
      L.ff = (C.ff || 0) * 0.8; L.ch = (C.ch || 0) * 0.7 * g; L.mm = C.mm || 0;
    }
    const out = this.W; out.fill(0);
    const put = (n, v) => {
      if (v < 0.01) return; let i = this.at[n];
      if (i === undefined) { const alt = INSTEAD[n]; if (!alt) return; i = this.at[alt[0]]; v *= alt[1]; if (i === undefined) return; }
      out[i] = Math.min(1.3, out[i] + v * this.gain);
    };
    for (const n in W) {
      const v = this.cur[n] = damp(this.cur[n] || 0, Math.min(1.25, W[n]) * (this.at.grin !== undefined && TRIM[n] || 1), over > 0.2 ? Math.max(rate, 18) : rate, dt);
      if (n === 'blink') put(n, Math.min(1, Math.max(shut, v)) / this.gain);
      else put(n, v + (L[n] || 0));
    }
    for (const n of LIPS) if (W[n] === undefined) put(n, L[n]);
    if (this.at.gaze !== undefined) out[this.at.gaze] = this.gx;
    if (this.at.look !== undefined) out[this.at.look] = this.gy;
  }
}
