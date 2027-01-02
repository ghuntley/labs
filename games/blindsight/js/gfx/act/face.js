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
  warm: { mouthSmile: 0.6, cheekSquint: 0.5, eyeSquint: 0.3, browInnerUp: 0.12, mouthDimple: 0.2 },
  joy: { mouthSmile: 1, cheekSquint: 0.9, eyeSquint: 0.55, browOuterUp: 0.35, browInnerUp: 0.15, jawOpen: 0.1, mouthUpperUp: 0.2, mouthDimple: 0.3 },
  amused: { mouthSmile1: 0.9, mouthSmile2: 0.6, cheekSquint1: 0.7, cheekSquint2: 0.45, eyeSquint: 0.45, browOuterUp1: 0.4, mouthDimple1: 0.35, jawOpen: 0.04 },
  smug: { mouthSmile1: 0.7, mouthSmile2: 0.15, mouthDimple1: 0.5, browOuterUp1: 0.6, browDown2: 0.3, eyeSquint: 0.35, eyeBlink: 0.12, mouthPress2: 0.25 },
  sly: { mouthSmile1: 0.5, mouthSmile2: 0.25, eyeSquint: 0.6, browDown: 0.4, browOuterUp1: 0.35, mouthPress: 0.15, cheekSquint: 0.35 },
  cold: { eyeSquint: 0.35, browDown: 0.35, mouthPress: 0.3, mouthFrown: 0.1, eyeBlink: 0.1 },
  stern: { browDown: 0.65, eyeSquint: 0.45, mouthPress: 0.4, mouthFrown: 0.2, mouthShrugLower: 0.15 },
  angry: { browDown: 1, eyeWide: 0.5, eyeSquint: 0.5, cheekSquint: 0.4, noseSneer: 0.7, mouthUpperUp: 0.3, mouthLowerDown: 0.3, mouthFrown: 0.25, mouthStretch: 0.3, jawOpen: 0.06 },
  afraid: { browInnerUp: 1, browOuterUp: 0.5, browDown: 0.25, eyeWide: 1, mouthStretch: 0.6, mouthFrown: 0.15, mouthLowerDown: 0.2, jawOpen: 0.12 },
  surprised: { browInnerUp: 0.8, browOuterUp: 1, eyeWide: 1, jawOpen: 0.2 },
  awe: { browInnerUp: 0.6, browOuterUp: 0.6, eyeWide: 0.6, jawOpen: 0.12, mouthSmile: 0.25 },
  sad: { browInnerUp: 0.9, browDown: 0.2, mouthFrown: 0.35, mouthShrugLower: 0.2, eyeBlink: 0.15, eyeSquint: 0.25, mouthStretch: 0.1 },
  grief: { browInnerUp: 1, browDown: 0.45, eyeSquint: 0.8, eyeBlink: 0.15, cheekSquint: 0.7, mouthFrown: 0.5, mouthStretch: 0.55, mouthShrugLower: 0.25, mouthLowerDown: 0.25, noseSneer: 0.3, jawOpen: 0.08 },
  pain: { browDown: 0.85, browInnerUp: 0.4, eyeSquint: 1, eyeBlink: 0.3, cheekSquint: 0.8, noseSneer: 0.7, mouthStretch: 0.6, mouthUpperUp: 0.3, mouthLowerDown: 0.3, mouthFrown: 0.2, jawOpen: 0.06 },
  tired: { eyeBlink: 0.32, browInnerUp: 0.3, mouthFrown: 0.15, jawOpen: 0.04, eyeSquint: 0.2 },
  disgust: { noseSneer1: 1, noseSneer2: 0.6, mouthUpperUp1: 0.5, mouthUpperUp2: 0.2, browDown: 0.65, eyeSquint: 0.6, cheekSquint1: 0.6, mouthFrown: 0.3 },
  determined: { browDown: 0.55, eyeSquint: 0.45, mouthPress: 0.35, mouthShrugLower: 0.12, mouthDimple: 0.15 },
  urgent: { browInnerUp: 0.6, browDown: 0.5, eyeWide: 0.75, mouthStretch: 0.35, jawOpen: 0.08 },
  thinking: { browDown1: 0.5, browOuterUp2: 0.5, eyeSquint1: 0.5, eyeSquint2: 0.2, mouthPress1: 0.3, mouthDimple1: 0.25, mouthLeft: 0.15 },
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

// Mouth poses for speech. The jaw leads and the lips stay relaxed, so ordinary talk does not bare the teeth.
export const MOUTHS = { PP: { mouthPress: 0.55, mouthRollLower: 0.25, mouthRollUpper: 0.2, mouthShrugLower: 0.1 }, FF: { jawOpen: 0.05, mouthRollLower: 0.75, mouthUpperUp: 0.25 },
  TH: { jawOpen: 0.16, tongueOut: 0.6, mouthUpperUp: 0.12, mouthLowerDown: 0.15 }, DD: { jawOpen: 0.15, tongueUp: 0.9, mouthUpperUp: 0.15, mouthLowerDown: 0.2, mouthStretch: 0.12 },
  kk: { jawOpen: 0.2, tongueUp: 0.3, mouthStretch: 0.15, mouthUpperUp: 0.15, mouthLowerDown: 0.15 }, CH: { jawOpen: 0.1, mouthFunnel: 0.6, mouthUpperUp: 0.2, mouthLowerDown: 0.25 },
  SS: { jawOpen: 0.06, mouthStretch: 0.3, mouthUpperUp: 0.2, mouthLowerDown: 0.3 }, nn: { jawOpen: 0.17, tongueUp: 1, mouthUpperUp: 0.15, mouthLowerDown: 0.15, mouthStretch: 0.1 },
  RR: { jawOpen: 0.14, mouthFunnel: 0.35, mouthPucker: 0.2, tongueUp: 0.4 }, aa: { jawOpen: 0.42, mouthLowerDown: 0.3, mouthUpperUp: 0.22, mouthStretch: 0.2 },
  E: { jawOpen: 0.26, mouthStretch: 0.4, mouthSmile: 0.12, mouthLowerDown: 0.3, mouthUpperUp: 0.25 }, I: { jawOpen: 0.15, mouthStretch: 0.4, mouthSmile: 0.18, mouthLowerDown: 0.3, mouthUpperUp: 0.28 },
  O: { jawOpen: 0.3, mouthFunnel: 0.6, mouthPucker: 0.15, mouthLowerDown: 0.15 }, U: { jawOpen: 0.1, mouthPucker: 0.65, mouthFunnel: 0.35 } };
const FB = VISEMES.map(v => { const m = mix(MOUTHS[v] || {}), o = []; m.forEach((x, i) => { if (x) o.push(i, x); }); return o; });
const OPENERS = CH.map((c, i) => (/^(jawOpen|mouthLowerDown|mouthUpperUp|mouthFunnel|tongue)/.test(c) ? i : -1)).filter(i => i >= 0);
const SP = new Float32Array(NC);
const extra = new Map();
const extraOf = o => { let m = extra.get(o); if (!m) extra.set(o, m = mix(o)); return m; };

export class Face {
  constructor(body, r) {
    this.b = body; this.r = r;
    const have = body.meta.shapes ? new Set(body.meta.shapes) : null;
    this.native = !!have && have.has('aa') && !have.has('mouthFunnel'); this.autoLids = body.meta.face?.lids === 'cast';
    this.cur = new Float32Array(NC); this.want = new Float32Array(NC); this.out = new Float32Array(NC); this.vis = new Float32Array(NV); this.visS = new Float32Array(NV);
    this.rate = Float32Array.from(CH, (c, i) => (UPPER[i] ? 1.3 : 0.85) * (0.85 + r() * 0.3));
    this.blinkT = 1 + r() * 3; this.blink = -1; this.blinkK = 1; this.again = false;
    this.beat = 0; this.beatSide = 1; this.ask = 0; this.laugh = 0; this.gasp = 0; this.sigh = 0; this.open = 0; this.talk = 0; this.t = r() * 10;
    this.tic = 0; this.ticK = 0; this.ticT = 1 + r() * 2; this.puff = 0; this.drift = r() * 6;
    this.shut = 0; this.force = null; this.held = 0; this.mood = ''; this.pucker = 0;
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
    // an expression swells as it arrives and settles while it is held
    if (st.mood !== this.mood) { this.mood = st.mood; this.held = 0; }
    this.held += dt;
    const swell = this.force ? 1 : A.exprGain * (1 + A.exprSwell * Math.exp(-this.held / 1.5) - 0.08) * (1 + 0.08 * Math.sin(t * 0.9 + this.drift));
    const E = expression(this.force || st.mood, P.side), k = Math.min(1.15, (this.force ? 1 : st.k) * ex * swell);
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
    let round = 0; SP.fill(0);
    for (let v = 1; v < NV; v++) {
      const s = this.visS[v] = snap || st.speaking ? V[v] : damp(this.visS[v], 0, 18, dt);
      round += s * ROUND[v];
      if (this.native) F[VISEMES[v]] = s; else if (s > 0.001) { const m = FB[v]; for (let i = 0; i < m.length; i += 2) SP[m[i]] += m[i + 1] * s; }
    }
    round = Math.min(1, round);
    this.open = snap ? open : damp(this.open, open, 20, dt);
    this.talk = snap ? +!!st.speaking : damp(this.talk, st.speaking ? 1 : 0, 8, dt);
    const tk = this.talk, o = this.open, live = Math.min(1.2, ex);

    // expression yields the mouth to speech
    if (tk > 0.01) {
      O[CI.jawOpen] *= 1 - 0.6 * tk;
      for (const n of ['mouthPressL', 'mouthPressR', 'mouthShrugLower', 'mouthRollLower', 'mouthRollUpper']) O[CI[n]] *= 1 - 0.75 * tk;
      for (const n of ['mouthSmileL', 'mouthSmileR', 'mouthFrownL', 'mouthFrownR', 'mouthStretchL', 'mouthStretchR']) O[CI[n]] *= 1 - (0.2 + 0.5 * round) * tk;
    }
    const shutL = this.visS[1];
    if (!this.native) {
      for (const i of OPENERS) { SP[i] *= 1 - shutL; O[i] *= 1 - shutL * 0.8; }
      SP[CI.jawOpen] *= A.jawGain * (fl.stiff ? 0.7 : 1) * (st.mood === 'angry' || st.mood === 'urgent' ? 1.15 : 1);
      // one corner of the mouth works a little harder
      for (let i = 0; i < NC; i++) if (SP[i]) O[i] += SP[i] * (SIDE[i] ? 1 + SIDE[i] * P.side * P.asym * 0.4 : 1);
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
      O[CI['cheekSquint' + s]] += o * 0.2 * live * (1 - round) + (g === P.side ? 0.03 : 0) * tk * live;
      O[CI['eyeSquint' + s]] += o * 0.1 * live + this.laugh * 0.4;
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
