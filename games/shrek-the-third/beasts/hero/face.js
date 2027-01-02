// Facial performance: expression recipes over shared shapes, visemes, blinks, eye darts,
// and sparse CPU blending of the shapes into the face mesh.
import { TUNE } from './tuning.js';

const both = (n, v, r = v) => ({ [n + 'L']: v, [n + 'R']: r });
// Extra channels: lid (upper lid droop 0..1), pupil (-1..1), gazeX/gazeY (rad), blush, tears, tremble, eyeSize.
export const EXPRESSIONS = {
  neutral: {},
  smile: { ...both('smile', 0.75), ...both('cheek', 0.45), ...both('squint', 0.2), ...both('browUp', 0.15) },
  grin: { ...both('smile', 1), ...both('cheek', 0.8), ...both('squint', 0.4), jawOpen: 0.16, wide: 0.35, ...both('lipUp', 0.45), lipDown: 0.4, ...both('browUp', 0.3) },
  laugh: { ...both('smile', 1), ...both('cheek', 1), ...both('squint', 0.75), lid: 0.3, jawOpen: 0.55, ...both('lipUp', 0.5), lipDown: 0.3, ...both('browUp', 0.35), ...both('browIn', 0.2) },
  smirk: { smileL: 0.85, smileR: -0.1, cheekL: 0.5, squintL: 0.35, squintR: 0.15, shift: 0.35, browUpR: 0.6, browDnL: 0.35, lid: 0.22, press: 0.3 },
  angry: { ...both('browDn', 1), ...both('frown', 0.6), sneer: 0.5, ...both('squint', 0.45), press: 0.5, ...both('lipUp', 0.2), pupil: -0.3 },
  rage: { ...both('browDn', 1.15), sneer: 1, ...both('lipUp', 0.9), lipDown: 0.8, jawOpen: 0.5, wide: 0.5, ...both('frown', 0.5), eyeWide: 0.35, ...both('squint', 0.3), pupil: -0.6, blush: 0.8, tremble: 0.5 },
  fear: { ...both('browIn', 1), ...both('browUp', 0.6), eyeWide: 1, wide: 0.7, ...both('frown', 0.6), jawOpen: 0.25, lipDown: 0.6, pupil: -0.7, tremble: 0.6 },
  pain: { ...both('browIn', 0.7), ...both('browDn', 0.6), ...both('squint', 1), lid: 0.45, sneer: 0.7, wide: 0.8, ...both('lipUp', 0.6), lipDown: 0.7, jawOpen: 0.15, ...both('frown', 0.5), ...both('cheek', 0.6) },
  surprise: { ...both('browUp', 1), eyeWide: 0.8, jawOpen: 0.4, funnel: 0.45, pupil: 0.2 },
  shock: { ...both('browUp', 1.2), ...both('browIn', 0.3), eyeWide: 1.2, jawOpen: 0.95, funnel: 0.3, ...both('frown', 0.3), pupil: -0.9 },
  sad: { ...both('browIn', 1), ...both('frown', 0.75), lid: 0.3, press: 0.25, gazeY: -0.12 },
  grief: { ...both('browIn', 1.2), ...both('browDn', 0.25), ...both('frown', 1), ...both('squint', 0.6), ...both('cheek', 0.4), lid: 0.4, jawOpen: 0.18, wide: 0.4, lipDown: 0.3, tears: 0.7, tremble: 0.4 },
  cry: { ...both('browIn', 1.2), ...both('frown', 1), ...both('squint', 1), ...both('cheek', 0.8), lid: 0.6, jawOpen: 0.45, wide: 0.6, ...both('lipUp', 0.4), lipDown: 0.5, sneer: 0.4, tears: 1, blush: 0.7, tremble: 1 },
  disgust: { sneer: 1, lipUpL: 0.9, lipUpR: 0.45, ...both('frown', 0.6), browDnL: 0.8, browDnR: 0.4, squintL: 0.8, squintR: 0.4, cheekL: 0.7, cheekR: 0.3, press: 0.2, shift: -0.2 },
  focus: { ...both('browDn', 0.55), ...both('squint', 0.5), lid: 0.15, press: 0.5 },
  awe: { ...both('browUp', 0.8), ...both('browIn', 0.35), eyeWide: 0.6, jawOpen: 0.28, funnel: 0.2, ...both('smile', 0.25), pupil: 0.8, gazeY: 0.1 },
  love: { ...both('smile', 0.6), ...both('cheek', 0.5), ...both('browIn', 0.55), ...both('browUp', 0.15), lid: 0.32, pupil: 1, blush: 0.8 },
  sly: { ...both('browDn', 0.6, 0.2), browUpR: 0.35, lid: 0.42, ...both('squint', 0.45), ...both('smile', 0.6, 0.35), shift: 0.2, gazeX: 0.15 },
  bored: { lid: 0.5, ...both('frown', 0.25), browUpL: 0.15, press: 0.2, shift: -0.25, ...both('browDn', 0.1) },
  confused: { browUpL: 0.9, browDnR: 0.75, squintR: 0.6, frownR: 0.5, frownL: 0.15, shift: 0.4, press: 0.3, lipUpL: 0.15, gazeY: 0.1, gazeX: -0.12 },
  pleading: { ...both('browIn', 1.1), ...both('browUp', 0.3), eyeWide: 0.55, ...both('frown', 0.4), pucker: 0.15, pupil: 1, tears: 0.35, gazeY: 0.08 },
  sleep: { lid: 1, jawOpen: 0.1, ...both('browIn', 0.1), noBlink: 1 },
  effort: { ...both('browDn', 0.9), ...both('squint', 0.8), lid: 0.2, sneer: 0.6, wide: 0.8, ...both('lipUp', 0.7), lipDown: 0.7, jawOpen: 0.1, ...both('frown', 0.4), blush: 0.6, tremble: 0.5 },
  determined: { ...both('browDn', 0.65), ...both('squint', 0.45), lid: 0.12, press: 0.5, ...both('frown', 0.15) },
  sheepish: { ...both('browIn', 0.9), ...both('smile', 0.6, 0.45), ...both('cheek', 0.4), wide: 0.5, ...both('lipUp', 0.5), lipDown: 0.55, jawOpen: 0.08, ...both('squint', 0.25), blush: 0.8, gazeX: 0.22, gazeY: -0.1 },
  dizzy: { browUpL: 0.6, browDnR: 0.4, browInR: 0.4, lid: 0.35, blinkR: 0.2, jawOpen: 0.3, smileL: 0.55, frownR: 0.35, shift: 0.5, pupil: 0.3 },
  shout: { jawOpen: 0.95, ...both('lipUp', 0.7), lipDown: 0.6, wide: 0.5, ...both('browDn', 0.8), sneer: 0.6, eyeWide: 0.3 },
  kiss: { pucker: 1, funnel: 0.15, lid: 0.92, ...both('browUp', 0.25), ...both('browIn', 0.3), blush: 0.5 },
};
// Accepted beyond FACES.
export const ALIASES = { happy: 'smile', joy: 'grin', wink: { blinkL: 1, smileL: 0.8, smileR: 0.4, cheekL: 0.8, browDnL: 0.4, browUpR: 0.3 }, worried: 'fear', yell: 'shout',
  suspicious: 'sly', tired: 'bored', sleepy: { lid: 0.65, ...both('browIn', 0.3) }, yawn: { jawOpen: 1, funnel: 0.4, lid: 0.8, ...both('squint', 0.8), ...both('browIn', 0.6) },
  puff: { puff: 1, press: 1, eyeWide: 0.4, ...both('browUp', 0.4) }, blow: { pucker: 0.8, funnel: 0.4, puff: 0.6, ...both('squint', 0.3) }, roar: { jawOpen: 1.1, ...both('lipUp', 1), lipDown: 0.8, wide: 0.5, ...both('browDn', 1), sneer: 1, eyeWide: 0.5 },
  embarrassed: { ...both('smile', 0.4, 0.2), ...both('browIn', 0.8), blush: 1, gazeX: 0.25, gazeY: -0.15, press: 0.4 } };

export const VISEMES = {
  A: { jawOpen: 0.62, ...both('lipUp', 0.2), lipDown: 0.2, wide: 0.1 },
  E: { jawOpen: 0.32, wide: 0.6, ...both('smile', 0.25), ...both('lipUp', 0.3), lipDown: 0.3 },
  I: { jawOpen: 0.2, wide: 0.75, ...both('smile', 0.3), ...both('lipUp', 0.35), lipDown: 0.35 },
  O: { jawOpen: 0.45, funnel: 0.9, pucker: 0.3 },
  U: { jawOpen: 0.14, pucker: 0.9, funnel: 0.5 },
  M: { jawOpen: 0, press: 1 },
  F: { jawOpen: 0.08, bite: 1 },
  L: { jawOpen: 0.35, ...both('lipUp', 0.2) },
  S: { jawOpen: 0.1, wide: 0.5, ...both('lipUp', 0.4), lipDown: 0.4 },
  W: { jawOpen: 0.1, pucker: 1, funnel: 0.3 },
  C: { jawOpen: 0.25, wide: 0.25, ...both('lipUp', 0.15), lipDown: 0.15 },
};
const VMAP = { a: 'A', aa: 'A', ah: 'A', e: 'E', ee: 'E', eh: 'E', ae: 'E', i: 'I', ih: 'I', iy: 'I', o: 'O', oh: 'O', ow: 'O', ao: 'O', u: 'U', oo: 'U', uw: 'U', ou: 'U', w: 'W', q: 'W',
  m: 'M', b: 'M', p: 'M', mb: 'M', mbp: 'M', bmp: 'M', pp: 'M', f: 'F', v: 'F', fv: 'F', ff: 'F', l: 'L', th: 'L', n: 'L', t: 'L', d: 'L', dd: 'L', nn: 'L', s: 'S', z: 'S', c: 'S', ch: 'S', sh: 'S', ss: 'S', j: 'S', k: 'C', g: 'C', kk: 'C', r: 'C', rr: 'C', h: 'C', y: 'I', x: 'S' };
export function visemeOf(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return ['C', 'A', 'E', 'I', 'O', 'U', 'M', 'F'][v] || 'C';
  if (VISEMES[v]) return v; const s = String(v).toLowerCase().replace(/^(viseme_|v_)/, '');
  if (s === 'sil' || s === 'rest' || s === 'x' || s === '_' || s === ' ') return 'sil';
  return VMAP[s] || VMAP[s[0]] || 'C';
}
const BABBLE = ['A', 'E', 'C', 'O', 'A', 'I', 'C', 'E', 'U', 'L', 'A', 'S'];
const MOUTHY = /^(jawOpen|wide|pucker|funnel|press|lipUp|lipDown|bite|shift)/;
const PSEUDO = new Set(['lid', 'pupil', 'gazeX', 'gazeY', 'blush', 'tears', 'tremble', 'noBlink', 'eyeSize']);

export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// Blends sparse shapes into position/normal buffers.
export class MorphMesh {
  constructor(base, normal, index, morphs, eyes) {
    this.base = base; this.n0 = normal; this.index = index; this.morphs = morphs; this.eyes = eyes || [];
    const n = base.length / 3; this.n = n;
    this.pos = new Float32Array(base); this.nrm = new Float32Array(normal);
    // weld map so normals stay smooth over uv seams; only touched vertices are recomputed
    const touched = new Uint8Array(n); for (const k in morphs) for (const i of morphs[k].idx) touched[i] = 1;
    const key = new Map(), weld = new Int32Array(n);
    for (let i = 0; i < n; i++) { const s = `${Math.round(base[i * 3] * 2e4)},${Math.round(base[i * 3 + 1] * 2e4)},${Math.round(base[i * 3 + 2] * 2e4)}`; const w = key.get(s); if (w === undefined) { key.set(s, i); weld[i] = i; } else { weld[i] = w; if (touched[i]) touched[w] = 1; } }
    const tris = [];
    for (let f = 0; f < index.length; f += 3) { const a = weld[index[f]], b = weld[index[f + 1]], c = weld[index[f + 2]]; if (touched[a] || touched[b] || touched[c]) { tris.push(a, b, c); } }
    this.weld = weld; this.tris = new Uint32Array(tris); this.acc = new Float32Array(n * 3);
    const list = []; for (let i = 0; i < n; i++) if (touched[weld[i]]) list.push(i);
    this.list = new Uint32Array(list);
    // rest geometric normals, to apply only the change onto authored normals
    this.g0 = new Float32Array(n * 3); this.geom(base, this.g0);
    // vertices that must stay out of the eyeballs
    this.lid = [];
    for (const e of this.eyes) for (const i of this.list) { const d = Math.hypot(base[i * 3] - e.c[0], base[i * 3 + 1] - e.c[1], base[i * 3 + 2] - e.c[2]); if (d < e.r * 1.5 && d > e.r * 0.9) this.lid.push(i, e.c[0], e.c[1], e.c[2], Math.min(d, e.r * 1.02)); }
    this.lid = new Float32Array(this.lid);
    this.last = {};
  }
  geom(P, out) {
    const T = this.tris, A = this.acc; A.fill(0);
    for (let f = 0; f < T.length; f += 3) {
      const a = T[f] * 3, b = T[f + 1] * 3, c = T[f + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      A[a] += x; A[a + 1] += y; A[a + 2] += z; A[b] += x; A[b + 1] += y; A[b + 2] += z; A[c] += x; A[c + 1] += y; A[c + 2] += z;
    }
    if (out) out.set(A);
  }
  apply(W, force) {
    let dirty = force; const L = this.last;
    if (!dirty) { for (const k in W) if (Math.abs((L[k] || 0) - W[k]) > 0.004) { dirty = true; break; } if (!dirty) for (const k in L) if (L[k] && !(k in W)) { dirty = true; break; } }
    if (!dirty) return false;
    const P = this.pos; P.set(this.base); this.last = {};
    for (const k in W) {
      const w = W[k], m = this.morphs[k]; if (!m || Math.abs(w) < 0.004) continue; this.last[k] = w;
      const I = m.idx, D = m.d;
      for (let j = 0; j < I.length; j++) { const i = I[j] * 3; P[i] += D[j * 3] * w; P[i + 1] += D[j * 3 + 1] * w; P[i + 2] += D[j * 3 + 2] * w; }
    }
    const E = this.lid;
    for (let j = 0; j < E.length; j += 5) {
      const i = E[j] * 3, x = P[i] - E[j + 1], y = P[i + 1] - E[j + 2], z = P[i + 2] - E[j + 3], d = Math.hypot(x, y, z);
      if (d < E[j + 4] && d > 1e-6) { const s = E[j + 4] / d; P[i] = E[j + 1] + x * s; P[i + 1] = E[j + 2] + y * s; P[i + 2] = E[j + 3] + z * s; }
    }
    this.geom(P); const A = this.acc, G = this.g0, N = this.nrm, N0 = this.n0;
    for (let j = 0; j < this.list.length; j++) {
      const i = this.list[j] * 3, w = this.weld[this.list[j]] * 3;
      const la = 1 / (Math.hypot(A[w], A[w + 1], A[w + 2]) || 1), lg = 1 / (Math.hypot(G[w], G[w + 1], G[w + 2]) || 1);
      const x = N0[i] + A[w] * la - G[w] * lg, y = N0[i + 1] + A[w + 1] * la - G[w + 1] * lg, z = N0[i + 2] + A[w + 2] * la - G[w + 2] * lg, l = 1 / (Math.hypot(x, y, z) || 1);
      N[i] = x * l; N[i + 1] = y * l; N[i + 2] = z * l;
    }
    return true;
  }
}

export class Face {
  constructor(o = {}) {
    this.rand = rng(o.seed || 1); this.over = o.expressions || {}; this.gain = o.gain || {}; this.rest = o.rest || {};
    this.target = {}; this.cur = {}; this.out = {}; this.ch = { lid: 0, pupil: 0, gazeX: 0, gazeY: 0, blush: 0, tears: 0, tremble: 0, noBlink: 0, eyeSize: 0 };
    this.chT = { ...this.ch };
    this.open = 0; this.openT = 0; this.vis = null; this.visW = {}; this.talk = 0;
    this.blinkIn = null; this.blinkT = -1; this.nextBlink = 1 + this.rand() * 3; this.again = false;
    this.dart = [0, 0]; this.dartT = [0, 0]; this.nextDart = 0.5; this.auto = o.auto !== false; this.t = this.rand() * 10;
    this.extra = {}; this.look = [0, 0];
  }
  recipe(n) { const r = this.over[n] || EXPRESSIONS[n] || ALIASES[n]; return typeof r === 'string' ? this.recipe(r) : r; }
  // weights: { expr: w, blink, blinkL, blinkR, lookX, lookY } ; raw shape names pass through.
  set(w) {
    const T = this.target = {}; for (const k in this.chT) this.chT[k] = 0;
    let blink = null; this.look[0] = this.look[1] = 0;
    if (!w) return;
    if (typeof w === 'string') w = { [w]: 1 };
    for (const k in w) {
      const v = +w[k] || 0;
      if (k === 'blink') { blink = v; continue; }
      if (k === 'lookX' || k === 'lookY') { this.look[k === 'lookX' ? 0 : 1] = v; continue; }
      if (!v) continue;
      const r = this.recipe(k);
      if (r) { for (const s in r) { if (PSEUDO.has(s)) this.chT[s] += r[s] * v; else T[s] = (T[s] || 0) + r[s] * v; } }
      else if (PSEUDO.has(k)) this.chT[k] += v; else T[k] = (T[k] || 0) + v;
    }
    this.blinkIn = blink; if (blink > 0.5) this.trustBlink = true;   // the caller animates blinks itself
  }
  mouth(open, vis) { this.openT = Math.max(0, Math.min(1.5, +open || 0)); this.vis = visemeOf(vis); if (vis && typeof vis === 'object') this.visObj = vis; else this.visObj = null; }
  snap() { this.cur = { ...this.target }; Object.assign(this.ch, this.chT); this.open = this.openT; this.snapV = true; }
  update(dt, gazePitch = 0) {
    const t = (this.t += dt), R = this.rand, T = this.target, C = this.cur;
    for (const k in T) if (!(k in C)) C[k] = 0;
    for (const k in C) { const g = T[k] || 0; C[k] = damp(C[k], g, g > C[k] ? TUNE.faceInRate : TUNE.faceOutRate, dt); if (!g && Math.abs(C[k]) < 0.003) delete C[k]; }
    for (const k in this.ch) this.ch[k] = damp(this.ch[k], this.chT[k], TUNE.faceInRate * 0.7, dt);
    // speech
    let oT = this.openT; const closed = this.vis === 'M';
    if (this.vis === 'sil') oT = 0;
    this.open = damp(this.open, oT, oT > this.open ? TUNE.mouthOpenRate : TUNE.mouthCloseRate, dt);
    // 'M' doubles as silence, so lips stay engaged only for a moment after the voice stops
    this.quiet = oT > 0.03 ? 0 : (this.quiet ?? 9) + dt;
    const active = oT > 0.03 || (closed && this.quiet < 0.25) || (this.vis === 'F' && this.quiet < 0.25) ? 1 : 0;
    this.talk = damp(this.talk, active, active ? 12 : 5, dt);
    let vis = this.vis && this.vis !== 'sil' ? this.vis : null;
    if (!vis && oT > 0.03) { // no viseme supplied: babble through plausible shapes
      const slot = Math.floor(t * 8); if (slot !== this.slot) { this.slot = slot; this.babble = BABBLE[Math.floor(R() * BABBLE.length)]; } vis = this.babble;
    }
    const vt = {};
    if (this.visObj) Object.assign(vt, this.visObj); else if (vis) vt[vis] = 1;
    for (const k in vt) if (!(k in this.visW)) this.visW[k] = 0;
    for (const k in this.visW) { this.visW[k] = this.snapV ? vt[k] || 0 : damp(this.visW[k], vt[k] || 0, TUNE.visemeRate, dt); if (!vt[k] && this.visW[k] < 0.01) delete this.visW[k]; }
    if (this.snapV) { this.talk = active; this.snapV = false; }
    const O = this.out = {};
    const add = (k, v) => { O[k] = (O[k] || 0) + v; };
    for (const k in this.rest) add(k, this.rest[k]);
    for (const k in C) add(k, C[k] * (MOUTHY.test(k) ? 1 - TUNE.talkDuck * this.talk * (k === 'jawOpen' || k === 'press' || k === 'pucker' ? 1.3 : 0.6) : 1));
    for (const k in this.extra) add(k, this.extra[k]);
    const amp = Math.min(1.3, this.open * 1.25);
    for (const v in this.visW) {
      const r = VISEMES[v] || VISEMES.C, w = this.visW[v], g = v === 'M' || v === 'F' ? w * Math.max(this.talk, 0.0) : w * (0.35 + 0.65 * Math.min(1, amp * 1.4)) * Math.max(this.talk, amp > 0.02 ? 1 : 0);
      for (const s in r) add(s, r[s] * (s === 'jawOpen' ? w * amp * TUNE.mouthGain * 1.6 : g));
    }
    if (closed) O.jawOpen = (O.jawOpen || 0) * (1 - (this.visW.M || 0));
    // idle blinks
    let b = 0;
    if (this.blinkIn !== null) b = this.blinkIn;
    if (this.auto && !this.trustBlink) {
      this.nextBlink -= dt;
      if (this.nextBlink <= 0 && this.blinkT < 0) { this.blinkT = 0; }
    }
    if (this.blinkT >= 0) {
      this.blinkT += dt; const { blinkCloseSec: c, blinkHoldSec: h, blinkOpenSec: o } = TUNE, x = this.blinkT;
      const v = x < c ? x / c : x < c + h ? 1 : 1 - (x - c - h) / o; b = Math.max(b, Math.min(1, Math.max(0, v)) ** 0.8);
      if (x > c + h + o) { this.blinkT = -1; const [lo, hi] = TUNE.blinkEverySec; if (!this.again && R() < TUNE.doubleBlinkChance) { this.again = true; this.nextBlink = 0.12; } else { this.again = false; this.nextBlink = lo + R() * (hi - lo); } }
    }
    // darts
    if (this.auto) {
      this.nextDart -= dt;
      if (this.nextDart <= 0) {
        const [lo, hi] = TUNE.dartEverySec, big = R() < 0.3, a = big ? TUNE.dartRad * (1 + this.talk) : TUNE.microDartRad * 2;
        this.dartT[0] = (R() * 2 - 1) * a * 1.4; this.dartT[1] = (R() * 2 - 1) * a * 0.7; if (R() < 0.35) this.dartT[0] = this.dartT[1] = 0;
        this.nextDart = lo + R() * (hi - lo);
        if (big && R() < 0.25 && this.blinkT < 0 && !this.trustBlink) this.blinkT = 0;
      }
      this.dart[0] = damp(this.dart[0], this.dartT[0], TUNE.dartRate, dt); this.dart[1] = damp(this.dart[1], this.dartT[1], TUNE.dartRate, dt);
    } else this.dart[0] = this.dart[1] = 0;
    const ch = this.ch;
    if (ch.tremble > 0.02) { const q = Math.sin(t * 31) * 0.5 + Math.sin(t * 19) * 0.5; add('jawOpen', 0.03 * ch.tremble * (q + 1)); add('frownL', 0.08 * ch.tremble * q); add('frownR', 0.08 * ch.tremble * q); }
    // lids follow vertical gaze
    const gp = gazePitch + this.dart[1] + ch.gazeY + this.look[1];
    const follow = -gp * TUNE.lidFollow * 1.6;
    if (follow < 0) add('eyeWide', -follow);
    const lid = Math.min(1, Math.max(0, ch.lid + Math.max(0, follow) * 0.6));
    for (const s of ['L', 'R']) {
      const k = 'blink' + s; let v = Math.max(O[k] || 0, 0) + lid; v = Math.min(1, v); v = v + (1 - v) * b; O[k] = v;
      if (v > 0.5) { const r = 1 - (v - 0.5) * 2; if (O['squint' + s]) O['squint' + s] *= r; if (O.eyeWide) O.eyeWide *= 0.5 + r * 0.5; }
    }
    for (const k in this.gain) if (O[k]) O[k] *= this.gain[k];
    for (const k in O) O[k] = Math.max(k === 'shift' ? -1.2 : -0.3, Math.min(1.35, O[k]));
    this.blink = b;
    return O;
  }
}
