// Facial performance: expression blending, single actions, lip sync, blinking and eye darts, evaluated on the CPU.
import { TUNING as T } from './tuning.js';

const VISEME = { sil: null, A: 'vA', AA: 'vA', AH: 'vA', E: 'vE', EH: 'vE', I: 'vI', IH: 'vI', O: 'vO', OH: 'vO', U: 'vU', OO: 'vU', W: 'vU', UW: 'vU', Q: 'vU',
  M: 'vM', B: 'vM', P: 'vM', PP: 'vM', F: 'vF', V: 'vF', FF: 'vF', L: 'vL', TH: 'vL', D: 'vL', T: 'vL', N: 'vL', DD: 'vL', NN: 'vL', K: 'vE', G: 'vE', KK: 'vE',
  S: 'vS', Z: 'vS', SS: 'vS', C: 'vC', CH: 'vC', SH: 'vC', J: 'vC', R: 'vO', RR: 'vO' };
const CLOSED = { vM: 1, vF: 1 };
// How much each expression drives wrinkles (forehead, around the eyes, frown and folds) and how open the jaw is.
const WR = { surprise: [0.8, 0, 0], fear: [0.6, 0, 0.2], awe: [0.5, 0, 0], sad: [0.5, 0, 0.3], grief: [0.7, 0.5, 0.5], smile: [0, 0.6, 0.25], smirk: [0.15, 0.15, 0.1],
  angry: [0, 0.3, 0.9], rage: [0, 0.5, 1], pain: [0.4, 0.9, 0.7], disgust: [0, 0.5, 0.9], focus: [0, 0.2, 0.4], effort: [0, 0.7, 0.8],
  shout: [0.1, 0.6, 1], strain: [0.1, 1, 1], doubt: [0.4, 0.2, 0.4], contempt: [0, 0.1, 0.3], worry: [0.5, 0, 0.2], relief: [0.3, 0.3, 0.1], laugh: [0, 0.9, 0.5], wince: [0.1, 0.9, 0.6], resolve: [0, 0.2, 0.4],
  browUp: [0.8, 0, 0], browDown: [0, 0.1, 0.9], browInner: [0.6, 0, 0.1], browOuter: [0.7, 0, 0], squint: [0, 0.8, 0.1], cheek: [0, 0.7, 0.2], sneer: [0, 0.4, 1], smileC: [0, 0.4, 0.4], frown: [0, 0, 0.2], lipUp: [0, 0.1, 0.4], stretch: [0, 0, 0.2] };
// One-sided expressions: what the right side gets where it differs from the left.
const WR_R = { doubt: [0, 0.4, 0.6], smirk: [0.4, 0, 0], contempt: [0, 0.2, 0.4] };
const WR_L = { doubt: [0.8, 0, 0], smirk: [0, 0.3, 0.4], contempt: [0, 0, 0.1] };
const JAW = { rage: 0.4, surprise: 0.35, fear: 0.12, awe: 0.18, grief: 0.13, pain: 0.12, smile: 0.08, effort: 0.06, shout: 0.55, laugh: 0.3, relief: 0.08, tired: 0.05, vA: 0.3, vE: 0.16, vI: 0.1, vO: 0.22, vU: 0.1, vL: 0.2, vC: 0.1, jaw: 0.6 };
// Expressions that mostly live in the mouth give way while speaking.
const MOUTHY = { smile: 0.35, smirk: 0.45, effort: 0.4, disgust: 0.3, strain: 0.4, resolve: 0.5, contempt: 0.4, doubt: 0.4 };

/** Expressions beyond FACES. */
export const EXPRESSIONS = ['shout', 'strain', 'doubt', 'contempt', 'worry', 'relief', 'tired', 'laugh', 'wince', 'resolve'];
/** Single actions added over expressions. Those in SIDED also take an L or R suffix. */
export const SIDED = ['browUp', 'browDown', 'browInner', 'browOuter', 'squint', 'widen', 'lid', 'cheek', 'sneer', 'smileC', 'frown', 'stretch', 'lipUp', 'lipDown'];
export const ACTIONS = [...SIDED, 'press', 'pucker', 'chin', 'puff', 'mouthLeft', 'mouthRight', 'jawFwd', 'flare', 'emphasis'];
const ACT = new Set(ACTIONS), SIDE = new Set(SIDED);
const MOUTH_ACT = new Set(['sneer', 'smileC', 'frown', 'stretch', 'lipUp', 'lipDown', 'press', 'pucker', 'chin', 'puff', 'mouthLeft', 'mouthRight', 'jawFwd']);
// What each viseme does to the rest of the face: cheeks, brows, lids.
const CARRY = { vA: [0.25, 0.5, 0.3], vE: [0.6, 0.25, 0], vI: [0.6, 0.15, -0.2], vO: [0, 0.5, 0.3], vU: [0, 0.3, 0.1], vM: [0, 0, -0.1], vF: [0.2, 0.1, 0], vL: [0.2, 0.2, 0], vS: [0.4, 0.1, -0.2], vC: [0.1, 0.15, 0] };

/** Per-vertex share of the left side, and the one-sided halves of morphs, made when first used. */
function sides(K) {
  if (K.sides) return K.sides;
  const F = K.face, L = new Float32Array(F.n);
  for (let i = 0; i < F.n; i++) { const t = Math.min(1, Math.max(0, (F.pos[i * 3] + 0.012) / 0.024)); L[i] = t * t * (3 - 2 * t); }
  return (K.sides = { L, made: new Map() });
}
function half(K, m, s) {
  if (!m) return null;
  const S = sides(K); let e = S.made.get(m); if (!e) S.made.set(m, e = []);
  if (e[s]) return e[s];
  const I = [], D = [];
  for (let i = 0; i < m.idx.length; i++) {
    const w = s ? 1 - S.L[m.idx[i]] : S.L[m.idx[i]]; if (w < 0.01) continue;
    I.push(m.idx[i]); D.push(m.d[i * 3] * w, m.d[i * 3 + 1] * w, m.d[i * 3 + 2] * w);
  }
  return (e[s] = { idx: Uint16Array.from(I), d: Float32Array.from(D) });
}
const morphOf = (K, k) => (k === 'lid' ? K.morphs.blink : K.morphs['a_' + k] || K.morphs[k]);

/** Resolve a channel name: {base, side (-1 both, 0 left, 1 right), act}. */
function channel(K, k) {
  const C = K.chan ||= {};
  if (k in C) return C[k];
  let c = null;
  if (k === 'emphasis' || k === 'asym') c = { base: k, side: -1, ctl: true };
  else if (ACT.has(k) && morphOf(K, k)) c = { base: k, side: -1, act: true };
  else if (K.morphs[k]) c = { base: k, side: -1, act: false };
  else if (/[LR]$/.test(k)) {
    const b = k.slice(0, -1), side = k.endsWith('L') ? 0 : 1;
    if (SIDE.has(b) && morphOf(K, b)) c = { base: b, side, act: true };
    else if (K.morphs[b] && !ACT.has(b) && b !== 'blink' && b !== 'seal' && b !== 'jaw' && b[0] !== 'v') c = { base: b, side, act: false };
  }
  return (C[k] = c);
}

export class Face {
  constructor(K, base, scale, head, rand) {
    this.K = K; this.base = base; this.scale = scale; this.head = head; this.rand = rand;
    this.P = new Float32Array(base); this.target = {}; this.cur = {}; this.vis = {};
    this.open = 0; this.openS = 0; this.viseme = null; this.blinkIn = null; this.blink = 0; this.autoBlink = 0; this.nextBlink = 1 + rand() * 3; this.blinkT = -1;
    this.dart = [0, 0]; this.dartT = [0, 0]; this.nextDart = 0.5; this.gaze = [0, 0]; this.seal = 0;
    this.wr = [0, 0, 0]; this.wrS = [0, 0, 0, 0, 0, 0]; this.jaw = 0; this.lids = 0; this.lidS = [0, 0]; this.lidTop = 0; this.lidBot = 0; this.lidMove = [0, 0, 0, 0];
    this.gain = 1; this.dirty = true; this.extra = {}; this.auto = 0; this.meshes = [];
    // each face favours one side a little
    let h = 7; for (const c of String(head?.name || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    this.lean = ((h % 2) ? 1 : -1) * (0.5 + ((h >>> 3) % 100) / 200);
    this.asym = null;
    // speech carried into the rest of the face
    this.sp = { slow: 0, fast: 0, beat: 0, beatT: 0, cool: 0, kind: 0, cheek: 0, lid: 0, on: 0, q: '' };
  }
  set(w) {
    this.target = {}; this.asym = null;
    for (const k in w) {
      if (k === 'blink') continue;
      if (k === 'asym') { this.asym = Math.max(-1, Math.min(1, +w[k] || 0)); continue; }
      if (w[k] > 0.001 && channel(this.K, k)) this.target[k] = Math.min(1.2, w[k]);
    }
    if (this.asym !== this._asym) { this._asym = this.asym; this.dirty = true; }
    if (w && w.blink !== undefined) this.blinkIn = +w.blink || 0; else if (this.blinkIn !== null) this.blinkIn = 0;
  }
  mouth(open, v) {
    this.open = Math.max(0, Math.min(1, open || 0));
    if (v === undefined || v === null) this.viseme = undefined;
    else { const k = String(v).replace(/^viseme_/i, ''); this.viseme = k.toLowerCase() === 'sil' ? null : (VISEME[k.toUpperCase()] ?? 'vA'); }
  }
  update(dt, active = true) {
    const r = this.rand, ease = 1 - Math.exp(-dt * T.faceEase);
    let changed = this.dirty;
    for (const k in this.target) if (!(k in this.cur)) this.cur[k] = 0;
    for (const k in this.cur) {
      const t = this.target[k] || 0, c = this.cur[k]; let n = c + (t - c) * ease;
      if (Math.abs(n - t) < 0.002) n = t;
      if (n !== c) { this.cur[k] = n; changed = true; }
      if (n === 0 && t === 0) delete this.cur[k];
    }
    // lip sync
    let vis = this.viseme;
    if (vis === undefined) { // no viseme supplied: cycle plausible shapes
      this.auto -= dt;
      if (this.open > 0.05 && this.auto <= 0) { this.auto = 0.07 + r() * 0.09; this.autoV = ['vA', 'vE', 'vO', 'vA', 'vI', 'vE', 'vU', 'vS', 'vL'][Math.floor(r() * 9)]; }
      vis = this.open > 0.02 ? this.autoV || 'vA' : null;
    }
    const me = 1 - Math.exp(-dt * T.mouthEase);
    if (vis && !(vis in this.vis)) this.vis[vis] = 0;
    for (const k in this.vis) {
      const t = k === vis ? (CLOSED[k] ? Math.max(0.7, this.open) : Math.min(1, this.open * T.mouthGain)) : 0;
      const c = this.vis[k]; let n = c + (t - c) * me; if (Math.abs(n - t) < 0.004) n = t;
      if (n !== c) { this.vis[k] = n; changed = true; }
      if (n === 0) delete this.vis[k];
    }
    if (this.speak(dt)) changed = true;
    // blinking
    let b = this.blinkIn;
    if (b === null || b === undefined) {
      this.nextBlink -= dt;
      if (this.nextBlink <= 0 && this.blinkT < 0) { this.blinkT = 0; this.nextBlink = T.blinkEvery[0] + r() * (T.blinkEvery[1] - T.blinkEvery[0]); if (r() < 0.15) this.nextBlink = 0.3; }
      b = 0;
      if (this.blinkT >= 0) { this.blinkT += dt / T.blinkDur; const u = this.blinkT; b = u < 0.35 ? u / 0.35 : Math.max(0, 1 - (u - 0.35) / 0.65); if (u >= 1) { this.blinkT = -1; b = 0; } }
    }
    if (Math.abs(b - this.blink) > 0.003) { this.blink = b; changed = true; }
    // saccades
    this.nextDart -= dt;
    if (this.nextDart <= 0) {
      this.nextDart = T.dartEvery[0] + r() * r() * (T.dartEvery[1] - T.dartEvery[0]);
      const big = r() < 0.2 ? 2.2 : 1; this.dartT = [(r() - 0.5) * T.dartAmp * big, (r() - 0.5) * T.dartAmp * 0.6 * big];
    }
    const de = 1 - Math.exp(-dt * 40);
    this.dart[0] += (this.dartT[0] - this.dart[0]) * de; this.dart[1] += (this.dartT[1] - this.dart[1]) * de;
    const gx = Math.round(this.gaze[0] * 50) / 50, gy = Math.round(this.gaze[1] * 50) / 50;
    if (gx !== this._gx || gy !== this._gy) { this._gx = gx; this._gy = gy; changed = true; }
    if (this.seal !== this._seal) { this._seal = this.seal; changed = true; }
    if (!changed) return false;
    if (!active) { this.dirty = true; return false; }
    this.dirty = false; this.evaluate(); return true;
  }
  /** Follow the rhythm of speech: stressed syllables lift the brows, and cheeks and lids move with the vowels. */
  speak(dt) {
    const s = this.sp; let o = 0, ch = 0, br = 0, ld = 0;
    for (const k in this.vis) { const w = this.vis[k], c = CARRY[k]; if (!c) continue; if (!CLOSED[k]) o = Math.max(o, w); ch += c[0] * w; br += c[1] * w; ld += c[2] * w; }
    if (o === 0 && s.on === 0 && s.beat === 0) return false;
    const f = k => 1 - Math.exp(-dt * k);
    s.fast += (o - s.fast) * f(14); s.slow += (o - s.slow) * f(1.5);
    s.on += ((o > 0.02 || s.slow > 0.08 ? 1 : 0) - s.on) * f(o > 0.02 ? 6 : 2.5); if (s.on < 0.01 && o === 0) s.on = 0;
    s.cool -= dt;
    if (s.cool <= 0 && s.fast - s.slow > 0.22 && br > 0.15) { // a stressed syllable
      s.beatT = Math.min(1, 0.45 + (s.fast - s.slow) * 1.5); s.cool = 0.7 + this.rand() * 1.1; s.kind = this.rand();
    }
    s.beatT *= Math.exp(-dt * 2.2); s.beat += (s.beatT - s.beat) * f(s.beatT > s.beat ? 12 : 5);
    if (s.beat < 0.005 && s.beatT < 0.005) s.beat = s.beatT = 0;
    s.cheek += (Math.min(1, ch) - s.cheek) * f(9); s.lid += (ld - s.lid) * f(7);
    const q = `${Math.round(s.beat * 40)},${Math.round(s.cheek * 30)},${Math.round(s.lid * 30)},${Math.round(s.on * 20)}`;
    if (q === s.q) return false; s.q = q; return true;
  }
  add(m, w) {
    if (!m || Math.abs(w) < 0.002) return;
    const P = this.P, I = m.idx, D = m.d, s = w * this.scale;
    for (let i = 0, j = 0; i < I.length; i++, j += 3) { const o = I[i] * 3; P[o] += D[j] * s; P[o + 1] += D[j + 1] * s; P[o + 2] += D[j + 2] * s; }
  }
  evaluate() {
    const K = this.K, M = K.morphs, LM = K.lidmove || {}, C = K.chan || {}; this.P.set(this.base);
    let talk = 0; for (const k in this.vis) talk = Math.max(talk, this.vis[k]);
    talk = Math.min(1, talk);
    const free = 1 - this.seal, S = this.lidS, MV = this.lidMove, W6 = this.wrS; let jaw = 0, fold = 1;
    S[0] = S[1] = 0; MV.fill(0); W6.fill(0);
    const lean = this.asym ?? this.lean * T.faceAsym;
    const put = (k, w, side = -1) => {
      if (w < 0.002 && w > -0.002) return;
      const m = morphOf(K, k), l = LM[k] || LM['a_' + k];
      if (side < 0) this.add(m, w); else this.add(half(K, m, side), w);
      for (let s = 0; s < 2; s++) {
        if (side >= 0 && side !== s) continue;
        if (l) { MV[s * 2] += l[1] * w; MV[s * 2 + 1] += l[2] * w; }
        const q = (s ? WR_R[k] : WR_L[k]) || WR[k]; if (q) { const f = w * fold; W6[s * 3] += q[0] * f; W6[s * 3 + 1] += q[1] * f; W6[s * 3 + 2] += q[2] * f; }
      }
    };
    // both sides, one a little stronger
    const both = (k, w, a) => {
      if (Math.abs(a) < 0.01) return put(k, w);
      const lo = w * (1 - Math.abs(a)); put(k, lo); put(k, w - lo, a > 0 ? 0 : 1);
    };
    let total = 0, stern = 0, emph = 0;
    for (const k in this.cur) { const c = C[k]; if (c && !c.act && !c.ctl) total += this.cur[k] * (c.side < 0 ? 1 : 0.6); }
    const norm = total > 1.3 ? 1.3 / total : 1;
    for (const k in this.cur) {
      const c = C[k]; if (!c) continue;
      if (c.ctl) { emph = this.cur[k]; continue; }
      const b = c.base;
      if (c.act) {
        let w = this.cur[k];
        if (b === 'lid') { if (c.side < 0) { S[0] += w; S[1] += w; } else S[c.side] += w; continue; }
        if (MOUTH_ACT.has(b)) w *= free * (1 - 0.4 * talk);
        if (b === 'browDown') stern += w;
        put(b, w, c.side); continue;
      }
      let w = this.cur[k] * norm * (b === 'sleep' ? 1 : this.gain);
      const shut = LM[b] ? LM[b][0] * Math.min(1, w) : 0;
      for (let s = 0; s < 2; s++) if (c.side < 0 || c.side === s) S[s] = shut >= 0.99 ? 1 : S[s] + shut;
      if (JAW[b] > 0.1) w *= (1 - 0.45 * talk) * free; else if (MOUTHY[b]) w *= 1 - MOUTHY[b] * talk;
      if (WR[b]) stern += WR[b][2] * w * (b === 'smile' || b === 'laugh' ? 0 : 1);
      if (c.side >= 0) put(b, w, c.side); else if (b === 'sleep' || b === 'jaw') put(b, w); else both(b, w, lean);
      jaw += (JAW[b] || 0) * w;
    }
    // overlapping visemes share one mouth
    let vt = 0; for (const k in this.vis) vt += this.vis[k];
    const vn = (vt > 1.1 ? 1.1 / vt : 1) * free * (1 - 0.5 * Math.min(1, jaw));
    for (const k in this.vis) { const w = this.vis[k] * vn; this.add(M[k], w); jaw += (JAW[k] || 0) * w; }
    // the rest of the face speaks too
    const sp = this.sp, live = T.speechLife * free * this.gain;
    if (live > 0 && (sp.on > 0 || sp.beat > 0 || emph > 0)) {
      const beat = Math.min(1.2, sp.beat * 0.5 + emph) * live, hard = Math.min(1, stern);
      const a = this.lean * 0.35; fold = 0.4;
      // calm speech lifts the brows; heated speech drives them down
      if (sp.kind < 0.7) both('browUp', beat * 0.55 * (1 - hard), a); else both('browInner', beat * 0.5 * (1 - hard), a);
      both('browDown', (beat * 0.4 + sp.on * 0.08 * live) * hard + (sp.kind > 0.85 ? beat * 0.25 : 0), a);
      both('cheek', sp.cheek * 0.35 * live, a);
      put('squint', (Math.max(0, -sp.lid) * 0.35 + sp.cheek * 0.06) * live);
      put('widen', (Math.max(0, sp.lid) * 0.35 + sp.beat * 0.12) * live * (1 - hard * 0.5));
      put('flare', sp.fast * 0.5 * live); fold = 1;
    } else if (emph > 0) both('browUp', emph * 0.5, this.lean * 0.3);
    for (const k in this.extra) put(k, this.extra[k]);
    // every closure goes through the blink fitted to this head
    for (let s = 0; s < 2; s++) { const l = Math.min(1, S[s]); S[s] = Math.min(1, l + this.blink * (1 - l)); }
    if (Math.abs(S[0] - S[1]) < 0.004) { if (S[0] > 0.003) { this.add(M.blink, S[0]); this.add(this.head.blink, S[0]); } }
    else for (let s = 0; s < 2; s++) if (S[s] > 0.003) { this.add(half(K, M.blink, s), S[s]); this.add(half(K, this.head.blink, s), S[s]); }
    const b = (S[0] + S[1]) / 2, open = Math.max(0, 1 - b), gx = this._gx, gy = this._gy;
    if (gy < 0) put('lookDown', Math.min(1, -gy * T.lidFollow) * open); else if (gy > 0) put('lookUp', Math.min(1, gy * 2.5) * open);
    if (gx > 0) this.add(M.lookLeft, Math.min(0.8, gx * 1.5) * open); else if (gx < 0) this.add(M.lookRight, Math.min(0.8, -gx * 1.5) * open);
    if (this.seal > 0) this.add(M.seal, this.seal);
    for (let i = 0; i < 3; i++) this.wr[i] = (W6[i] + W6[i + 3]) / 2;
    for (let i = 0; i < 4; i++) MV[i] *= Math.max(0, 1 - S[i >> 1]);
    this.jaw = Math.min(1, jaw); this.lids = b; this.lidTop = (MV[0] + MV[2]) / 2; this.lidBot = (MV[1] + MV[3]) / 2;
  }
}
