// Facial performance: expression blending, lip sync, blinking and eye darts, evaluated on the CPU.
import { TUNING as T } from './tuning.js';

const VISEME = { sil: null, A: 'vA', AA: 'vA', AH: 'vA', E: 'vE', EH: 'vE', I: 'vI', IH: 'vI', O: 'vO', OH: 'vO', U: 'vU', OO: 'vU', W: 'vU', UW: 'vU', Q: 'vU',
  M: 'vM', B: 'vM', P: 'vM', PP: 'vM', F: 'vF', V: 'vF', FF: 'vF', L: 'vL', TH: 'vL', D: 'vL', T: 'vL', N: 'vL', DD: 'vL', NN: 'vL', K: 'vE', G: 'vE', KK: 'vE',
  S: 'vS', Z: 'vS', SS: 'vS', C: 'vC', CH: 'vC', SH: 'vC', J: 'vC', R: 'vO', RR: 'vO' };
const CLOSED = { vM: 1, vF: 1 };
// How much each expression drives wrinkles (forehead, around the eyes, frown and folds) and how open the jaw is.
const WR = { surprise: [0.8, 0, 0], fear: [0.6, 0, 0.2], awe: [0.5, 0, 0], sad: [0.5, 0, 0.3], grief: [0.7, 0.5, 0.5], smile: [0, 0.6, 0.25], smirk: [0.15, 0.15, 0.1],
  angry: [0, 0.3, 0.9], rage: [0, 0.5, 1], pain: [0.4, 0.9, 0.7], disgust: [0, 0.5, 0.9], focus: [0, 0.2, 0.4], effort: [0, 0.7, 0.8],
  laugh: [0.1, 1, 0.5], grin: [0, 0.8, 0.4], shout: [0.3, 0.5, 0.9], skeptic: [0.5, 0.2, 0.4], confused: [0.6, 0.2, 0.4], weary: [0.2, 0, 0.1], squint: [0, 0.9, 0.4], wide: [0.5, 0, 0],
  frown: [0, 0, 0.3], sneer: [0, 0.3, 0.8], pout: [0.3, 0, 0.1], grimace: [0.3, 0.4, 0.5], gasp: [0.8, 0, 0], browDown: [0, 0.1, 0.7], browSad: [0.7, 0, 0.1], browUp: [0.8, 0, 0] };
const JAW = { rage: 0.4, surprise: 0.35, fear: 0.12, awe: 0.18, grief: 0.13, pain: 0.12, smile: 0.08, effort: 0.06, vA: 0.3, vE: 0.16, vI: 0.1, vO: 0.22, vU: 0.1, vL: 0.2, vC: 0.1, jaw: 0.6,
  laugh: 0.3, grin: 0.06, shout: 0.55, confused: 0.08, weary: 0.05, grimace: 0.05, gasp: 0.4, tongue: 0.3 };
// Expressions that mostly live in the mouth give way while speaking.
const MOUTHY = { smile: 0.35, smirk: 0.45, effort: 0.4, disgust: 0.3, grin: 0.4, frown: 0.6, sneer: 0.4, pout: 0.7, grimace: 0.6, puff: 1, skeptic: 0.2 };

export class Face {
  constructor(K, base, scale, head, rand) {
    this.K = K; this.base = base; this.scale = scale; this.head = head; this.rand = rand;
    this.P = new Float32Array(base); this.target = {}; this.cur = {}; this.vis = {};
    this.open = 0; this.openS = 0; this.viseme = null; this.blinkIn = null; this.blink = 0; this.autoBlink = 0; this.nextBlink = 1 + rand() * 3; this.blinkT = -1;
    this.dart = [0, 0]; this.dartT = [0, 0]; this.nextDart = 0.5; this.gaze = [0, 0]; this.seal = 0;
    this.wr = [0, 0, 0]; this.jaw = 0; this.lids = 0; this.lidTop = 0; this.lidBot = 0; this.gain = 1; this.dirty = true; this.extra = {}; this.auto = 0; this.meshes = [];
  }
  set(w) {
    this.target = {};
    for (const k in w) { if (k === 'blink') continue; if (w[k] > 0.001 && this.K.morphs[k]) this.target[k] = Math.min(1.2, w[k]); }
    if (w && w.blink !== undefined) this.blinkIn = +w.blink || 0; else if (this.blinkIn !== null) this.blinkIn = 0;
  }
  mouth(open, v) {
    this.open = Math.max(0, Math.min(1, open || 0));
    if (v === undefined || v === null) this.viseme = undefined;
    else { const k = String(v).replace(/^viseme_/i, ''); this.viseme = k.toLowerCase() === 'sil' ? null : (VISEME[k.toUpperCase()] ?? 'vA'); }
  }
  /** Direct viseme weights, e.g. { vA: 0.6, vO: 0.2 }. */
  lips(w) { this.direct = w; }
  settle() { this.cur = { ...this.target }; this.dirty = true; }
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
    const D = this.direct;
    if (D) { for (const k in D) if (D[k] > 0.004 && !(k in this.vis)) this.vis[k] = 0; }
    else if (vis === undefined) { // no viseme supplied: cycle plausible shapes
      this.auto -= dt;
      if (this.open > 0.05 && this.auto <= 0) { this.auto = 0.07 + r() * 0.09; this.autoV = ['vA', 'vE', 'vO', 'vA', 'vI', 'vE', 'vU', 'vS', 'vL'][Math.floor(r() * 9)]; }
      vis = this.open > 0.02 ? this.autoV || 'vA' : null;
    }
    const me = 1 - Math.exp(-dt * T.mouthEase);
    if (!D && vis && !(vis in this.vis)) this.vis[vis] = 0;
    for (const k in this.vis) {
      const t = D ? Math.min(1.1, (D[k] || 0) * T.mouthGain) : k === vis ? (CLOSED[k] ? Math.max(0.7, this.open) : Math.min(1, this.open * T.mouthGain)) : 0;
      const c = this.vis[k]; let n = c + (t - c) * me; if (Math.abs(n - t) < 0.004) n = t;
      if (n !== c) { this.vis[k] = n; changed = true; }
      if (n === 0) delete this.vis[k];
    }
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
    if (this.lid !== this._lid) { this._lid = this.lid; changed = true; }
    if (!changed) return false;
    if (!active) { this.dirty = true; return false; }
    this.dirty = false; this.evaluate(); return true;
  }
  add(m, w) {
    if (!m || Math.abs(w) < 0.002) return;
    const P = this.P, I = m.idx, D = m.d, s = w * this.scale;
    for (let i = 0, j = 0; i < I.length; i++, j += 3) { const o = I[i] * 3; P[o] += D[j] * s; P[o + 1] += D[j + 1] * s; P[o + 2] += D[j + 2] * s; }
  }
  evaluate() {
    const M = this.K.morphs, LM = this.K.lidmove || {}; this.P.set(this.base);
    let talk = 0; for (const k in this.vis) talk = Math.max(talk, this.vis[k]);
    talk = Math.min(1, talk);
    const free = 1 - this.seal; let jaw = 0, lids = 0, top = 0, bot = 0; const wr = this.wr; wr[0] = wr[1] = wr[2] = 0;
    const put = (k, w) => { this.add(M[k], w); const l = LM[k]; if (l) { top += l[1] * w; bot += l[2] * w; } };
    let total = 0; for (const k in this.cur) total += this.cur[k];
    const norm = total > 1.3 ? 1.3 / total : 1;
    for (const k in this.cur) {
      let w = this.cur[k] * norm * (k === 'sleep' ? 1 : this.gain);
      const shut = LM[k] ? LM[k][0] * Math.min(1, w) : 0;
      lids = shut >= 0.99 ? 1 : lids + shut;
      if (JAW[k] > 0.1) w *= (1 - 0.45 * talk) * free; else if (MOUTHY[k]) w *= 1 - MOUTHY[k] * talk;
      put(k, w); jaw += (JAW[k] || 0) * w;
      const q = WR[k]; if (q) { wr[0] += q[0] * w; wr[1] += q[1] * w; wr[2] += q[2] * w; }
    }
    // overlapping visemes share one mouth
    let vt = 0; for (const k in this.vis) vt += this.vis[k];
    const vn = (vt > 1.1 ? 1.1 / vt : 1) * free * (1 - 0.5 * Math.min(1, jaw));
    for (const k in this.vis) { const w = this.vis[k] * vn; this.add(M[k], w); jaw += (JAW[k] || 0) * w; }
    for (const k in this.extra) put(k, this.extra[k]);
    // every closure goes through the blink fitted to this head
    lids = Math.min(1, lids);
    const b = Math.min(1, lids + (this.lid || 0) * (1 - lids)); const bb = b + this.blink * (1 - b);
    if (bb > 0.003) { this.add(M.blink, bb); this.add(this.head.blink, bb); }
    const open = Math.max(0, 1 - bb), gx = this._gx, gy = this._gy;
    if (gy < 0) put('lookDown', Math.min(1, -gy * 2.5) * open); else if (gy > 0) put('lookUp', Math.min(1, gy * 2.5) * open);
    if (gx > 0) this.add(M.lookLeft, Math.min(0.8, gx * 1.5) * open); else if (gx < 0) this.add(M.lookRight, Math.min(0.8, -gx * 1.5) * open);
    this.jaw = Math.min(1, jaw); this.lids = Math.min(1, bb); this.lidTop = top * open; this.lidBot = bot * open;
  }
}
