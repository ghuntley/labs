// Facial acting: expression, speech, blinks and the small movements that ride on the voice.
import { VISEMES, SHAPES } from '../core/rig.js';
import { clamp, damp, smooth } from '../../util.js';
import { A } from './tuning.js';
import { NV, ROUND } from './speech.js';

const SIDED = new Set(['eyeBlink', 'eyeWide', 'eyeSquint', 'browDown', 'browOuterUp', 'cheekSquint', 'noseSneer', 'mouthSmile', 'mouthFrown', 'mouthDimple', 'mouthStretch', 'mouthPress', 'mouthLowerDown', 'mouthUpperUp']);
export const CH = [...SHAPES, 'tongueUp', 'tongueOut'];
const CI = Object.fromEntries(CH.map((c, i) => [c, i]));
const NC = CH.length;
// side of each channel: +1 left, -1 right
const SIDE = CH.map(c => (SIDED.has(c.slice(0, -1)) ? (c.endsWith('L') ? 1 : -1) : 0));
const MOUTH = CH.map(c => /^(mouth|jaw|tongue)/.test(c));
const UPPER = CH.map(c => /^(brow|eye|nose)/.test(c));

function mix(o) {
  const a = new Float32Array(NC);
  for (const [k, v] of Object.entries(o)) {
    if (SIDED.has(k)) { a[CI[k + 'L']] += v; a[CI[k + 'R']] += v; } else if (k in CI) a[CI[k]] += v; else throw new Error('no shape ' + k);
  }
  return a;
}

// Expressions at full strength. Names ending in 1 or 2 fall on the person's stronger or weaker side.
const RAW = {
  neutral: {},
  warm: { mouthSmile: 0.55, cheekSquint: 0.35, eyeSquint: 0.18, browInnerUp: 0.15, mouthDimple: 0.15 },
  joy: { mouthSmile: 0.95, cheekSquint: 0.7, eyeSquint: 0.35, browOuterUp: 0.3, browInnerUp: 0.2, jawOpen: 0.12, mouthUpperUp: 0.25 },
  amused: { mouthSmile1: 0.8, mouthSmile2: 0.5, cheekSquint1: 0.5, cheekSquint2: 0.3, eyeSquint: 0.3, browOuterUp1: 0.35, mouthDimple1: 0.3 },
  smug: { mouthSmile1: 0.6, mouthSmile2: 0.15, mouthDimple1: 0.4, browOuterUp1: 0.5, browDown2: 0.2, eyeSquint: 0.25, eyeBlink: 0.12, mouthPress2: 0.3 },
  sly: { mouthSmile1: 0.4, mouthSmile2: 0.2, eyeSquint: 0.45, browDown: 0.3, browOuterUp1: 0.3, mouthPress: 0.2, cheekSquint: 0.2 },
  cold: { eyeSquint: 0.25, browDown: 0.25, mouthPress: 0.35, mouthFrown: 0.15, eyeBlink: 0.1 },
  stern: { browDown: 0.5, eyeSquint: 0.3, mouthPress: 0.45, mouthFrown: 0.3, mouthShrugLower: 0.3 },
  angry: { browDown: 0.95, eyeWide: 0.35, eyeSquint: 0.35, noseSneer: 0.45, mouthUpperUp: 0.35, mouthLowerDown: 0.25, mouthFrown: 0.35, mouthStretch: 0.2, mouthPress: 0.3 },
  afraid: { browInnerUp: 0.85, browOuterUp: 0.35, browDown: 0.2, eyeWide: 0.8, mouthStretch: 0.45, mouthFrown: 0.25, jawOpen: 0.1 },
  surprised: { browInnerUp: 0.7, browOuterUp: 0.85, eyeWide: 0.75, jawOpen: 0.22 },
  awe: { browInnerUp: 0.55, browOuterUp: 0.5, eyeWide: 0.45, jawOpen: 0.14, mouthSmile: 0.2 },
  sad: { browInnerUp: 0.8, browDown: 0.15, mouthFrown: 0.55, mouthShrugLower: 0.4, eyeBlink: 0.15, eyeSquint: 0.15, mouthStretch: 0.1 },
  grief: { browInnerUp: 1, browDown: 0.35, eyeSquint: 0.6, cheekSquint: 0.5, mouthFrown: 0.8, mouthStretch: 0.45, mouthShrugLower: 0.5, noseSneer: 0.2, jawOpen: 0.08 },
  pain: { browDown: 0.7, browInnerUp: 0.4, eyeSquint: 0.85, eyeBlink: 0.25, cheekSquint: 0.6, noseSneer: 0.5, mouthStretch: 0.5, mouthUpperUp: 0.35, mouthFrown: 0.3 },
  tired: { eyeBlink: 0.35, browInnerUp: 0.25, mouthFrown: 0.2, jawOpen: 0.05, eyeSquint: 0.1 },
  disgust: { noseSneer1: 0.75, noseSneer2: 0.4, mouthUpperUp1: 0.6, mouthUpperUp2: 0.25, browDown: 0.5, eyeSquint: 0.4, cheekSquint1: 0.4, mouthFrown: 0.4 },
  determined: { browDown: 0.45, eyeSquint: 0.3, mouthPress: 0.4, mouthShrugLower: 0.25, mouthDimple: 0.15 },
  urgent: { browInnerUp: 0.5, browDown: 0.4, eyeWide: 0.55, mouthStretch: 0.3, jawOpen: 0.08 },
  thinking: { browDown1: 0.4, browOuterUp2: 0.4, eyeSquint1: 0.35, eyeSquint2: 0.15, mouthPress1: 0.35, mouthDimple1: 0.2 },
};
const TABLE = {};
for (const [m, o] of Object.entries(RAW)) for (const side of [1, -1]) {
  const r = {};
  for (const [k, v] of Object.entries(o)) {
    const d = k.slice(-1);
    if (d === '1' || d === '2') { const left = (d === '1') === (side > 0); const n = k.slice(0, -1) + (left ? 'L' : 'R'); r[n] = (r[n] || 0) + v; } else r[k] = (r[k] || 0) + v;
  }
  TABLE[m + side] = mix(r);
}
export const expression = (m, side = 1) => TABLE[m + (side < 0 ? -1 : 1)] || TABLE.neutral1;

// What a listener shows on hearing a mood.
export const HEARD = { warm: 'warm', joy: 'warm', amused: 'amused', smug: 'thinking', sly: 'thinking', cold: 'stern', stern: 'thinking', angry: 'afraid', afraid: 'afraid',
  surprised: 'surprised', awe: 'awe', sad: 'sad', grief: 'sad', pain: 'sad', tired: 'sad', disgust: 'stern', determined: 'determined', urgent: 'urgent', thinking: 'thinking', neutral: 'neutral' };

// Used when a body has no visemes of its own.
const FALLBACK = { PP: { mouthPress: 0.7, mouthRollLower: 0.3 }, FF: { jawOpen: 0.06, mouthRollLower: 0.8, mouthUpperUp: 0.4 }, TH: { jawOpen: 0.16, mouthUpperUp: 0.2 },
  DD: { jawOpen: 0.16, mouthUpperUp: 0.4, mouthStretch: 0.2 }, kk: { jawOpen: 0.2, mouthStretch: 0.3, mouthUpperUp: 0.4 }, CH: { jawOpen: 0.1, mouthFunnel: 0.5, mouthUpperUp: 0.3 },
  SS: { jawOpen: 0.05, mouthStretch: 0.35, mouthUpperUp: 0.4, mouthLowerDown: 0.4 }, nn: { jawOpen: 0.18, mouthUpperUp: 0.4 }, RR: { jawOpen: 0.14, mouthFunnel: 0.35, mouthPucker: 0.15 },
  aa: { jawOpen: 0.36, mouthUpperUp: 0.6, mouthStretch: 0.4, mouthLowerDown: 0.2 }, E: { jawOpen: 0.2, mouthStretch: 0.5, mouthSmile: 0.3, mouthUpperUp: 0.6 },
  I: { jawOpen: 0.12, mouthStretch: 0.45, mouthSmile: 0.35, mouthUpperUp: 0.6 }, O: { jawOpen: 0.25, mouthFunnel: 0.45, mouthUpperUp: 0.5 }, U: { jawOpen: 0.09, mouthPucker: 0.6, mouthFunnel: 0.35 } };
const FB = VISEMES.map(v => mix(FALLBACK[v] || {}));
const extra = new Map();
const extraOf = o => { let m = extra.get(o); if (!m) extra.set(o, m = mix(o)); return m; };

export class Face {
  constructor(body, r) {
    this.b = body; this.r = r;
    const have = body.meta.shapes ? new Set(body.meta.shapes) : null;
    this.native = !have || have.has('aa'); this.autoLids = body.meta.face?.lids === 'cast';
    this.cur = new Float32Array(NC); this.want = new Float32Array(NC); this.out = new Float32Array(NC); this.vis = new Float32Array(NV); this.visS = new Float32Array(NV);
    this.rate = Float32Array.from(CH, (c, i) => (UPPER[i] ? 1.3 : 0.85) * (0.85 + r() * 0.3));
    this.blinkT = 1 + r() * 3; this.blink = -1; this.blinkK = 1; this.again = false;
    this.beat = 0; this.beatSide = 1; this.ask = 0; this.laugh = 0; this.gasp = 0; this.sigh = 0; this.open = 0; this.talk = 0; this.t = r() * 10;
    this.tic = 0; this.ticK = 0; this.ticT = 1 + r() * 2; this.puff = 0; this.drift = r() * 6;
    this.shut = 0; this.force = null;
  }
  doBlink(k = 1) { if (this.blink < 0) { this.blink = 0; this.blinkK = k; } }
  cue(c, P) {
    if (c.k === 'beat') { this.beat = Math.max(this.beat, c.s); this.beatSide = this.r() < 0.7 ? P.side : -P.side; }
    else if (c.k === 'ask') this.ask = 1;
    else if (c.k === 'laugh') this.laugh = c.s + 0.3;
    else if (c.k === 'gasp') this.gasp = 1;
    else if (c.k === 'sigh') this.sigh = 1;
    else if (c.k === 'cough') this.gasp = 0.7;
    if ((c.k === 'end' || c.k === 'start') && P.blink > 0 && this.r() < 0.3 * P.blink) this.doBlink();
  }

  // st: { P, mood, k, line, t, speaking, stress, state, gazePitch, gain, live }
  update(dt, st, snap) {
    const P = st.P, r = this.r, W = this.want, C = this.cur, O = this.out, F = this.b.face;
    this.t += dt; const t = this.t, ex = P.expr;
    W.fill(0);
    const E = expression(this.force || st.mood, P.side), k = (this.force ? 1 : st.k) * ex;
    for (let i = 0; i < NC; i++) W[i] = E[i] * k;
    if (P.face) { const X = extraOf(P.face); for (let i = 0; i < NC; i++) W[i] += X[i]; }
    if (st.stress > 0) { const X = expression('afraid', P.side); for (let i = 0; i < NC; i++) W[i] += X[i] * st.stress * 0.45 * Math.max(ex, 0.3); }
    const L = st.line, fl = L?.flags || {};
    if (st.speaking && L) {
      if (fl.tears) { const X = expression('grief', P.side); for (let i = 0; i < NC; i++) W[i] = Math.max(W[i], X[i] * 0.6 * ex); }
      if (fl.grin) { const X = expression('amused', P.side); for (let i = 0; i < NC; i++) W[i] = Math.max(W[i], X[i] * 0.7 * ex); }
      if (fl.stiff) { W[CI.mouthPressL] += 0.2 * ex; W[CI.mouthPressR] += 0.2 * ex; }
      if (fl.teeth) { W[CI.mouthUpperUpL] += 0.5; W[CI.mouthUpperUpR] += 0.5; W[CI.mouthSmileL] += 0.5; W[CI.mouthSmileR] += 0.5; }
    }
    if (st.teeth) { W[CI.mouthSmileL] = W[CI.mouthSmileR] = 0.8; W[CI.mouthUpperUpL] = W[CI.mouthUpperUpR] = 0.7; W[CI.mouthLowerDownL] = W[CI.mouthLowerDownR] = 0.5; W[CI.jawOpen] = 0.08; W[CI.eyeWideL] = W[CI.eyeWideR] = 0.4; }
    if (st.state === 'seize') { const X = expression('pain'); for (let i = 0; i < NC; i++) W[i] = X[i] * 0.7; W[CI.jawOpen] = 0.15 + 0.1 * Math.sin(t * 17); W[CI.eyeWideL] = W[CI.eyeWideR] = 0.6; }
    if (st.state === 'dead' && !st.speaking) { W.fill(0); W[CI.jawOpen] = 0.12; }
    // each person favours one side
    const as = P.asym * (0.7 + 0.3 * Math.sin(t * 0.4 + this.drift));
    for (let i = 0; i < NC; i++) {
      if (SIDE[i]) W[i] *= 1 + SIDE[i] * P.side * as * 0.5;
      if (snap) C[i] = W[i];
      else C[i] = damp(C[i], W[i], (W[i] > C[i] ? A.exprInPerS : A.exprOutPerS) * this.rate[i], dt);
      O[i] = C[i];
    }

    // speech
    let open = 0;
    const V = this.vis;
    if (st.speaking && L && L.voiced) {
      let g = A.lipGain * P.lips * (0.8 + 0.4 * (L.e ?? 0.5));
      if (fl.shout) g *= 1.3; if (fl.whisper) g *= 0.7; if (fl.stiff) g *= 0.75;
      open = L.visemes(st.t, V, g);
      if (fl.shout) O[CI.jawOpen] += open * 0.18;
    } else if (st.speaking) {
      const m = st.mouth ?? (0.5 + 0.5 * Math.sin(t * 13) * Math.sin(t * 5.1 + 1));
      V.fill(0); const c = 0.5 + 0.5 * Math.sin(t * 4.3), d = 0.5 + 0.5 * Math.sin(t * 2.9 + 1);
      V[10] = m * (1 - c * 0.6); V[11] = m * c * 0.6; V[13] = m * d * 0.4; open = m * 0.7;
    } else V.fill(0);
    let round = 0;
    for (let v = 1; v < NV; v++) {
      const s = this.visS[v] = snap || st.speaking ? V[v] : damp(this.visS[v], 0, 18, dt);
      round += s * ROUND[v];
      if (this.native) F[VISEMES[v]] = s; else if (s > 0.001) for (let i = 0; i < NC; i++) O[i] += FB[v][i] * s;
    }
    this.open = snap ? open : damp(this.open, open, 20, dt);
    this.talk = snap ? +!!st.speaking : damp(this.talk, st.speaking ? 1 : 0, 8, dt);
    const tk = this.talk, o = this.open, live = Math.min(1.2, ex);

    // expression yields the mouth to speech
    if (tk > 0.01) {
      O[CI.jawOpen] *= 1 - 0.6 * tk;
      for (const n of ['mouthPressL', 'mouthPressR', 'mouthShrugLower', 'mouthRollLower', 'mouthRollUpper']) O[CI[n]] *= 1 - 0.75 * tk;
      for (const n of ['mouthSmileL', 'mouthSmileR', 'mouthFrownL', 'mouthFrownR', 'mouthStretchL', 'mouthStretchR']) O[CI[n]] *= 1 - 0.25 * tk;
    }
    // cheeks and brows ride on the voice
    this.beat = damp(this.beat, 0, 3.2, dt); this.ask = damp(this.ask, 0, 1.3, dt);
    this.laugh = Math.max(0, this.laugh - dt * 0.6); this.gasp = damp(this.gasp, 0, 3, dt); this.sigh = damp(this.sigh, 0, 1.2, dt);
    const dark = st.mood === 'angry' || st.mood === 'stern' || st.mood === 'disgust' || st.mood === 'determined' || st.mood === 'cold';
    const bt = this.beat * live * (P.head > 0.3 ? 1 : 0.3);
    for (const [s, g] of [['L', 1], ['R', -1]]) {
      const w = g === this.beatSide ? 1 : 0.65;
      if (dark) O[CI['browDown' + s]] += bt * 0.3 * w; else O[CI['browOuterUp' + s]] += bt * 0.4 * w + this.ask * 0.35 * live;
      O[CI['eyeWide' + s]] += bt * (dark ? 0.15 : 0.12) + this.gasp * 0.5;
      O[CI['cheekSquint' + s]] += o * 0.12 * live * (1 - round) + (g === P.side ? 0.03 : 0) * tk * live;
      O[CI['eyeSquint' + s]] += o * 0.06 * live + this.laugh * 0.4;
      O[CI['mouthSmile' + s]] += this.laugh * 0.6 * live;
      O[CI['cheekSquint' + s]] += this.laugh * 0.5 * live;
      O[CI['mouthDimple' + s]] += (g === P.side ? 0.08 : 0) * o * live;
      // looking up lifts the brows
      if (st.gazePitch > 0) O[CI['browOuterUp' + s]] += st.gazePitch * 0.6 * live;
    }
    if (!dark) O[CI.browInnerUp] += bt * 0.2 + this.ask * 0.25 * live;
    O[CI.jawOpen] += this.gasp * 0.2 + this.laugh * 0.12 * (0.6 + 0.4 * Math.sin(t * 28)) + this.sigh * 0.1;
    if (fl.tremble || st.stress > 0.5) { const q = Math.sin(t * 31) * 0.04 * live; O[CI.mouthFrownL] += q; O[CI.mouthShrugLower] += 0.1 + q; }
    if (this.puff > 0) { O[CI.mouthFunnel] += this.puff * 0.5; O[CI.jawOpen] += this.puff * 0.08; }
    if (this.pucker > 0) O[CI.mouthPucker] += this.pucker * 0.7;

    // tics
    if (P.tic) {
      this.ticT -= dt;
      if (this.ticT < 0) { this.ticT = (0.8 + r() * 3) / (1 + st.stress); this.tic = 1; this.ticK = Math.floor(r() * 4); }
      this.tic = damp(this.tic, 0, 9, dt); const q = Math.sin(Math.min(1, this.tic) * Math.PI) * P.tic;
      if (this.ticK === 0) { O[CI.eyeSquintR] += q; O[CI.eyeBlinkR] += q * 0.5; O[CI.cheekSquintR] += q * 0.7; }
      else if (this.ticK === 1) { O[CI.mouthSmileR] += q * 0.6; O[CI.mouthStretchR] += q * 0.5; O[CI.noseSneerR] += q * 0.4; }
      else if (this.ticK === 2) { O[CI.browOuterUpL] += q; O[CI.browOuterUpR] += q * 0.7; O[CI.eyeWideL] += q * 0.4; }
      else { O[CI.noseSneerL] += q * 0.6; O[CI.mouthUpperUpL] += q * 0.5; }
    }

    // blinks
    const rate = P.blink * (1 + st.stress * 0.8) * (st.mood === 'afraid' ? 1.4 : st.mood === 'surprised' || st.mood === 'awe' ? 0.5 : 1) * (st.speaking ? 1.2 : 1);
    if (rate > 0) {
      this.blinkT -= dt * rate;
      if (this.blinkT <= 0 && this.blink < 0) { this.doBlink(r() < 0.1 ? 0.7 : 1); this.again = !this.again && r() < 0.12; this.blinkT = this.again ? 0.3 : A.blinkMinS + r() * (A.blinkMaxS - A.blinkMinS); }
    }
    let b = 0;
    if (this.blink >= 0) {
      this.blink += dt * (st.mood === 'tired' ? 0.6 : 1);
      const c = A.blinkCloseS, h = c + A.blinkHoldS, e = h + A.blinkOpenS, x = this.blink;
      b = x < c ? smooth(x / c) : x < h ? 1 : 1 - smooth((x - h) / A.blinkOpenS);
      b *= this.blinkK; if (x > e) this.blink = -1;
    }
    const shut = st.state === 'sleep' ? 1 : st.state === 'dead' && !st.speaking ? 0.75 : this.sigh * 0.4 + (st.shut || 0);
    this.shut = snap ? shut : damp(this.shut, shut, 6, dt);
    b = Math.max(b, this.shut);
    O[CI.eyeBlinkL] = Math.max(O[CI.eyeBlinkL], b); O[CI.eyeBlinkR] = Math.max(O[CI.eyeBlinkR], b * 0.98);
    if (!this.autoLids) { const p = st.gazePitch || 0; O[CI.eyeLookUp] = clamp(p / 0.35, 0, 1); O[CI.eyeLookDown] = clamp(-p / 0.35, 0, 1); }
    for (let i = 0; i < NC; i++) F[CH[i]] = clamp(O[i], 0, 1);
  }
}
