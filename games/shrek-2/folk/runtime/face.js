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
  kiss: { pucker: 1, funnel: 0.15, lid: 0.92, ...both('browUp', 0.25), ...both('browIn', 0.3), blush: 0.5 },
};
// Accepted beyond FACES.
export const ALIASES = { happy: 'smile', joy: 'grin', wink: { blinkL: 1, smileL: 0.8, smileR: 0.4, cheekL: 0.8, browDnL: 0.4, browUpR: 0.3 }, worried: 'fear', determined: 'focus', yell: 'rage', shout: 'rage',
  suspicious: 'sly', tired: 'bored', sleepy: { lid: 0.65, ...both('browIn', 0.3) }, yawn: { jawOpen: 1, funnel: 0.4, lid: 0.8, ...both('squint', 0.8), ...both('browIn', 0.6) },
  puff: { puff: 1, press: 1, eyeWide: 0.4, ...both('browUp', 0.4) }, blow: { pucker: 0.8, funnel: 0.4, puff: 0.6, ...both('squint', 0.3) }, roar: { jawOpen: 1.1, ...both('lipUp', 1), lipDown: 0.8, wide: 0.5, ...both('browDn', 1), sneer: 1, eyeWide: 0.5 },
  embarrassed: { ...both('smile', 0.4, 0.2), ...both('browIn', 0.8), blush: 1, gazeX: 0.25, gazeY: -0.15, press: 0.4 }, dizzy: { lid: 0.45, jawOpen: 0.25, smileL: 0.5, frownR: 0.3, ...both('browIn', 0.5) } };

// Speech shapes. Keys match the lip sync tracks in audio/lips.js. Each recipe is the full shape at weight 1.
export const VISEME_KEYS = ['A', 'E', 'I', 'O', 'U', 'M', 'F', 'L', 'S', 'C', 'T', 'R', 'W'];
export const LEGACY = { A: 'A', E: 'E', I: 'I', O: 'O', U: 'U', M: 'M', F: 'F', L: 'E', S: 'I', C: 'I', T: 'E', R: 'U', W: 'U' };
export const VISEMES = {
  A: { jawOpen: 0.78, ...both('lipUp', 0.22), lipDown: 0.28, wide: 0.12, ...both('cheek', 0.12), flare: 0.3, chin: 0.1 },
  E: { jawOpen: 0.45, wide: 0.4, ...both('lipUp', 0.28), lipDown: 0.3, ...both('smile', 0.12), ...both('cheek', 0.15), tongueUp: 0.15 },
  I: { jawOpen: 0.2, wide: 0.75, ...both('smile', 0.3), ...both('lipUp', 0.35), lipDown: 0.35, ...both('cheek', 0.3), ...both('squint', 0.08), tongueUp: 0.3 },
  O: { jawOpen: 0.6, funnel: 0.85, pucker: 0.2, jawFwd: 0.2, chin: 0.15 },
  U: { jawOpen: 0.16, pucker: 0.85, funnel: 0.5, chin: 0.2, jawFwd: 0.2 },
  M: { jawOpen: 0, press: 1, chin: 0.55 },
  F: { jawOpen: 0.08, bite: 1, ...both('lipUp', 0.2), chin: 0.3 },
  L: { jawOpen: 0.4, ...both('lipUp', 0.25), lipDown: 0.15, wide: 0.15, tongueUp: 1 },
  S: { jawOpen: 0.1, wide: 0.45, ...both('lipUp', 0.4), lipDown: 0.4, ...both('cheek', 0.12), tongueUp: 0.5, jawFwd: 0.25 },
  C: { jawOpen: 0.14, funnel: 0.4, pucker: 0.05, wide: 0.25, ...both('lipUp', 0.5), lipDown: 0.5, jawFwd: 0.5, chin: 0.25, flare: 0.15 },
  T: { jawOpen: 0.26, ...both('lipUp', 0.35), lipDown: 0.3, wide: 0.2, tongueOut: 1 },
  R: { jawOpen: 0.2, pucker: 0.4, funnel: 0.45, ...both('lipUp', 0.2), tongueUp: 0.45, chin: 0.15 },
  W: { jawOpen: 0.1, pucker: 1.1, funnel: 0.35, chin: 0.3, jawFwd: 0.25 },
};
// How strongly each shape holds its ground against its neighbours when coarticulating, and how much rounding it carries over.
const DOMINANCE = { A: 1, E: 0.9, I: 0.9, O: 1, U: 1, M: 1.6, F: 1.5, L: 0.6, S: 0.6, C: 0.9, T: 0.7, R: 0.8, W: 1.2 };
const ROUND = { O: 1, U: 1, W: 1, R: 0.5, C: 0.4 };
const VMAP = { a: 'A', aa: 'A', ah: 'A', ae: 'A', ay: 'A', aw: 'A', e: 'E', eh: 'E', ey: 'E', i: 'I', ee: 'I', ih: 'I', iy: 'I', y: 'I', o: 'O', oh: 'O', ow: 'O', ao: 'O', oy: 'O', u: 'U', oo: 'U', uw: 'U', uh: 'U', ou: 'U',
  w: 'W', q: 'W', wq: 'W', qu: 'W', wh: 'W', m: 'M', b: 'M', p: 'M', mb: 'M', mbp: 'M', bmp: 'M', pp: 'M', f: 'F', v: 'F', fv: 'F', ff: 'F', l: 'L', ll: 'L',
  th: 'T', dh: 'T', s: 'S', z: 'S', ss: 'S', st: 'S', sz: 'S', t: 'S', d: 'S', dd: 'S', td: 'S', n: 'S', nn: 'S', ng: 'S', k: 'S', g: 'S', kk: 'S', kg: 'S', h: 'S', hh: 'S', x: 'S',
  c: 'S', ch: 'C', sh: 'C', j: 'C', jh: 'C', zh: 'C', chsh: 'C', r: 'R', rr: 'R', er: 'R' };
export function visemeOf(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return ['S', 'A', 'E', 'I', 'O', 'U', 'M', 'F'][v] || 'S';
  if (VISEMES[v]) return v; const s = String(v).toLowerCase().replace(/^(viseme_|v_)/, '');
  if (s === 'sil' || s === 'rest' || s === 'x' || s === '_' || s === ' ') return 'sil';
  return VMAP[s] || VMAP[s.slice(0, 2)] || VMAP[s[0]] || 'S';
}
const BABBLE = ['A', 'E', 'S', 'O', 'A', 'I', 'L', 'E', 'U', 'S', 'A', 'C', 'M', 'R', 'E', 'W', 'T', 'F'];
const MOUTHY = /^(jawOpen|wide|pucker|funnel|press|lipUp|lipDown|bite|shift|chin|jawFwd|tongue)/;
const PSEUDO = new Set(['lid', 'pupil', 'gazeX', 'gazeY', 'blush', 'tears', 'tremble', 'noBlink', 'eyeSize']);

export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// Blends sparse shapes into position/normal buffers. Only the first `nf` vertices move.
export class MorphMesh {
  // Shared per assembled look.
  static prepare(base, index, morphs, eyes, nf) {
    const n = nf ?? base.length / 3, S = { nf: n, eyes: eyes || [] };
    // weld map so normals stay smooth over uv seams; only touched vertices are recomputed
    const touched = new Uint8Array(n); for (const k in morphs) for (const i of morphs[k].idx) touched[i] = 1;
    const key = new Map(), weld = new Int32Array(n);
    for (let i = 0; i < n; i++) { const s = `${Math.round(base[i * 3] * 2e4)},${Math.round(base[i * 3 + 1] * 2e4)},${Math.round(base[i * 3 + 2] * 2e4)}`; const w = key.get(s); if (w === undefined) { key.set(s, i); weld[i] = i; } else { weld[i] = w; if (touched[i]) touched[w] = 1; } }
    const tris = [];
    for (let f = 0; f < index.length; f += 3) { const a = weld[index[f]], b = weld[index[f + 1]], c = weld[index[f + 2]]; if (touched[a] || touched[b] || touched[c]) tris.push(a, b, c); }
    S.weld = weld; S.tris = new Uint32Array(tris); S.acc = new Float32Array(n * 3);
    const list = []; for (let i = 0; i < n; i++) if (touched[weld[i]]) list.push(i);
    S.list = new Uint32Array(list);
    S.g0 = new Float32Array(n * 3); geom(S, base); S.g0.set(S.acc);
    const lid = [];
    for (const e of S.eyes) for (const i of S.list) { const d = Math.hypot(base[i * 3] - e.c[0], base[i * 3 + 1] - e.c[1], base[i * 3 + 2] - e.c[2]); if (d < e.r * 1.5 && d > e.r * 0.9) lid.push(i, e.c[0], e.c[1], e.c[2], Math.min(d, e.r * 1.02)); }
    S.lid = new Float32Array(lid);
    return S;
  }
  constructor(base, normal, index, morphs, eyes, nf, prep) {
    this.base = base; this.n0 = normal; this.morphs = morphs;
    this.S = prep || MorphMesh.prepare(base, index, morphs, eyes, nf); this.nf = this.S.nf;
    this.front = base.subarray(0, this.nf * 3);
    this.pos = new Float32Array(base); this.nrm = new Float32Array(normal);
    this.last = {};
  }
  apply(W, force) {
    let dirty = force; const L = this.last;
    if (!dirty) { for (const k in W) if (Math.abs((L[k] || 0) - W[k]) > 0.004) { dirty = true; break; } if (!dirty) for (const k in L) if (L[k] && !(k in W)) { dirty = true; break; } }
    if (!dirty) return false;
    const P = this.pos, S = this.S; P.set(this.front); this.last = {};
    for (const k in W) {
      const w = W[k], m = this.morphs[k]; if (!m || Math.abs(w) < 0.004) continue; this.last[k] = w;
      const I = m.idx, D = m.d;
      for (let j = 0; j < I.length; j++) { const i = I[j] * 3; P[i] += D[j * 3] * w; P[i + 1] += D[j * 3 + 1] * w; P[i + 2] += D[j * 3 + 2] * w; }
    }
    const E = S.lid;
    for (let j = 0; j < E.length; j += 5) {
      const i = E[j] * 3, x = P[i] - E[j + 1], y = P[i + 1] - E[j + 2], z = P[i + 2] - E[j + 3], d = Math.hypot(x, y, z);
      if (d < E[j + 4] && d > 1e-6) { const s = E[j + 4] / d; P[i] = E[j + 1] + x * s; P[i + 1] = E[j + 2] + y * s; P[i + 2] = E[j + 3] + z * s; }
    }
    geom(S, P); const A = S.acc, G = S.g0, N = this.nrm, N0 = this.n0, list = S.list, weld = S.weld;
    for (let j = 0; j < list.length; j++) {
      const i = list[j] * 3, w = weld[list[j]] * 3;
      const la = 1 / (Math.hypot(A[w], A[w + 1], A[w + 2]) || 1), lg = 1 / (Math.hypot(G[w], G[w + 1], G[w + 2]) || 1);
      const x = N0[i] + A[w] * la - G[w] * lg, y = N0[i + 1] + A[w + 1] * la - G[w + 1] * lg, z = N0[i + 2] + A[w + 2] * la - G[w + 2] * lg, l = 1 / (Math.hypot(x, y, z) || 1);
      N[i] = x * l; N[i + 1] = y * l; N[i + 2] = z * l;
    }
    return true;
  }
}
function geom(S, P) {
  const T = S.tris, A = S.acc; A.fill(0);
  for (let f = 0; f < T.length; f += 3) {
    const a = T[f] * 3, b = T[f + 1] * 3, c = T[f + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    A[a] += x; A[a + 1] += y; A[a + 2] += z; A[b] += x; A[b + 1] += y; A[b + 2] += z; A[c] += x; A[c + 1] += y; A[c + 2] += z;
  }
}

export class Face {
  constructor(o = {}) {
    this.rand = rng(o.seed || 1); this.over = o.expressions || {}; this.gain = o.gain || {}; this.rest = o.rest || {};
    this.target = {}; this.cur = {}; this.out = {}; this.ch = { lid: 0, pupil: 0, gazeX: 0, gazeY: 0, blush: 0, tears: 0, tremble: 0, noBlink: 0, eyeSize: 0 };
    this.chT = { ...this.ch };
    this.open = 0; this.openT = 0; this.vis = null; this.visW = {}; this.talk = 0;
    this.blend = null; this.stressT = null; this.stress = 0; this.env = 0; this.slow = 0; this.life = 1; this.carry = 0; this.side = this.rand() < 0.5 ? 1 : -1; this.beatSide = this.side;
    this.asym = o.asym ?? TUNE.faceAsym; this.crease = [0, 0, 0, 0, 0, 0, 0, 0];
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
  // weights: { A..W: 0..1 } blended shapes summing to at most 1. stress: emphasis 0..1, or null to estimate it.
  mouth(open, vis, weights, stress) {
    this.openT = Math.max(0, Math.min(1.5, +open || 0));
    if (vis && typeof vis === 'object') { weights ||= vis; vis = null; }
    this.vis = visemeOf(vis);
    if (weights && typeof weights === 'object') {
      const B = this.blend ||= {}; for (const k in B) B[k] = 0; let sum = 0;
      for (const k in weights) { const w = +weights[k]; if (!(w > 0)) continue; const v = VISEMES[k] ? k : visemeOf(k); if (!VISEMES[v]) continue; B[v] = (B[v] || 0) + Math.min(1.5, w); sum += Math.min(1.5, w); }
      if (sum > 1.2) for (const k in B) B[k] *= 1.2 / sum;
    } else this.blend = null;
    this.stressT = stress == null || !Number.isFinite(+stress) ? null : Math.max(0, Math.min(1, +stress));
  }
  snap() { this.cur = { ...this.target }; Object.assign(this.ch, this.chT); this.open = this.openT; this.snapV = true; }
  update(dt, gazePitch = 0) {
    const t = (this.t += dt), R = this.rand, T = this.target, C = this.cur;
    for (const k in T) if (!(k in C)) C[k] = 0;
    for (const k in C) { const g = T[k] || 0; C[k] = damp(C[k], g, g > C[k] ? TUNE.faceInRate : TUNE.faceOutRate, dt); if (!g && Math.abs(C[k]) < 0.003) delete C[k]; }
    for (const k in this.ch) this.ch[k] = damp(this.ch[k], this.chT[k], TUNE.faceInRate * 0.7, dt);
    // speech
    const B = this.blend, snap = this.snapV; this.snapV = false;
    let oT = this.openT, bsum = 0; if (B) for (const k in B) bsum += B[k];
    const closed = !B && this.vis === 'M';
    if (!B && this.vis === 'sil') oT = 0;
    if (B) oT = Math.max(oT, Math.min(1, bsum) * (1 - (B.M || 0) * 0.8));
    this.open = damp(this.open, oT, oT > this.open ? TUNE.mouthOpenRate : TUNE.mouthCloseRate, dt);
    // 'M' doubles as silence, so lips stay engaged only for a moment after the voice stops
    this.quiet = oT > 0.03 || bsum > 0.03 ? 0 : (this.quiet ?? 9) + dt;
    const active = oT > 0.03 || bsum > 0.03 || ((closed || this.vis === 'F') && this.quiet < 0.25) ? 1 : 0;
    this.talk = snap ? active : damp(this.talk, active, active ? 12 : 5, dt);
    const vt = this.vt ||= {}; for (const k in vt) vt[k] = 0;
    if (B) { for (const k in B) vt[k] = B[k]; this.blended = true; }
    else {
      let vis = this.vis && this.vis !== 'sil' ? this.vis : null;
      if (!vis && oT > 0.03) { // no viseme supplied: babble through plausible shapes
        const slot = Math.floor(t * 8); if (slot !== this.slot) { this.slot = slot; this.babble = BABBLE[Math.floor(R() * BABBLE.length)]; } vis = this.babble;
      }
      if (vis) {
        // coarticulation: rounding lingers over the consonants that follow, and weak shapes yield to it
        const rd = ROUND[vis] || 0; this.carry = snap ? rd : Math.max(rd, damp(this.carry, 0, TUNE.carryRate, dt));
        const dom = DOMINANCE[vis] || 1, bleed = rd ? 0 : this.carry * Math.max(0, 1.2 - dom) * TUNE.carry;
        vt[vis] = 1 - bleed; if (bleed > 0.01) vt.U = bleed;
      } else this.carry = damp(this.carry, 0, TUNE.carryRate, dt);
      if (active) this.blended = false;
    }
    for (const k in vt) if (vt[k] && !(k in this.visW)) this.visW[k] = 0;
    for (const k in this.visW) {
      const g = vt[k] || 0, rate = this.blended ? TUNE.blendRate : TUNE.visemeRate * (g > this.visW[k] ? DOMINANCE[k] || 1 : 0.8);
      this.visW[k] = snap ? g : damp(this.visW[k], g, rate, dt); if (!g && this.visW[k] < 0.005) delete this.visW[k];
    }
    const O = this.out = {};
    const add = (k, v) => { O[k] = (O[k] || 0) + v; };
    for (const k in this.rest) add(k, this.rest[k]);
    const asym = this.asym * this.side;
    for (const k in C) {
      let w = C[k] * (MOUTHY.test(k) ? 1 - TUNE.talkDuck * this.talk * (k === 'jawOpen' || k === 'press' || k === 'pucker' ? 1.3 : 0.6) : 1);
      // no face is perfectly even: one side leads a little
      const end = k.charCodeAt(k.length - 1); if (asym && !k.startsWith('blink')) { if (end === 76) w *= 1 + asym; else if (end === 82) w *= 1 - asym; }
      add(k, w);
    }
    for (const k in this.extra) add(k, this.extra[k]);
    const amp = Math.min(1.3, this.open * 1.25), life = this.life;
    let jaw = 0, shut = 0;
    for (const v in this.visW) {
      const r = VISEMES[v] || VISEMES.S, w = this.visW[v];
      const g = this.blended ? w : v === 'M' || v === 'F' ? w * this.talk : w * (0.35 + 0.65 * Math.min(1, amp * 1.4)) * Math.max(this.talk, amp > 0.02 ? 1 : 0);
      const gj = this.blended ? w * TUNE.blendJaw : w * amp * TUNE.mouthGain * 1.3;
      if (v === 'M') shut = g;
      for (const s in r) {
        if (s === 'jawOpen') { jaw += r[s] * gj; continue; }
        add(s, r[s] * g * (s.startsWith('cheek') || s.startsWith('squint') || s === 'flare' || s === 'chin' ? life : 1));
      }
    }
    if (jaw) add('jawOpen', jaw);
    if (closed) shut = this.visW.M || 0;
    if (shut > 0) O.jawOpen = (O.jawOpen || 0) * (1 - Math.min(1, shut) * (this.blended ? 0.8 : 1));
    // emphasis: brows and eyes ride the stressed syllables
    const loud = Math.min(1, Math.max(this.open, jaw * 1.3));
    this.env = damp(this.env, loud, loud > this.env ? 20 : 6, dt); this.slow = damp(this.slow, loud, 2.2, dt);
    const sT = this.stressT ?? Math.max(0, Math.min(1, (this.env - this.slow * 0.85) * 2.6));
    if (sT > 0.45 && this.stress < 0.3 && !this.armed) { this.armed = true; if (R() < 0.5) this.beatSide = -this.beatSide; } else if (sT < 0.15) this.armed = false;
    this.stress = snap ? sT : damp(this.stress, sT, sT > this.stress ? TUNE.stressInRate : TUNE.stressOutRate, dt);
    if (life > 0 && (this.stress > 0.01 || this.talk > 0.01)) {
      const s = this.stress * life * TUNE.stressBrow, angry = Math.min(1, ((C.browDnL || 0) + (C.browDnR || 0)) * 0.6), sad = Math.min(1, ((C.browInL || 0) + (C.browInR || 0)) * 0.6);
      const key = angry > 0.4 ? 'browDn' : sad > 0.4 ? 'browIn' : 'browUp', lead = this.beatSide > 0 ? 'L' : 'R', lag = this.beatSide > 0 ? 'R' : 'L';
      add(key + lead, s); add(key + lag, s * 0.65);
      if (key === 'browUp') add('eyeWide', s * 0.35); else { add('squint' + lead, s * 0.4); add('squint' + lag, s * 0.3); }
      // the jaw wanders a little off centre while talking
      add('shift', Math.sin(t * 1.7) * Math.sin(t * 0.63 + 1) * 0.12 * this.talk * life * (1 - shut));
    }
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
    }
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
    // creases that deepen with expression: [brow up L/R, frown between brows L/R, smile fold L/R, nose wrinkle, chin]
    const q = k => Math.max(0, O[k] || 0), c1 = (x, a = 0.25) => Math.max(0, Math.min(1, (x - a) / (1.1 - a))), K = this.crease;
    ['L', 'R'].forEach((s, i) => {
      K[i] = c1(q('browUp' + s) + q('browIn' + s) * 0.5);
      K[2 + i] = c1(q('browDn' + s) + q('browIn' + s) * 0.3);
      K[4 + i] = c1(q('smile' + s) * 0.8 + q('cheek' + s) * 0.4 + q('lipUp' + s) * 0.3 + q('wide') * 0.2 + q('squint' + s) * 0.2, 0.2);
    });
    K[6] = c1(q('sneer') + (q('lipUpL') + q('lipUpR')) * 0.12, 0.3); K[7] = c1(q('chin') + q('press') * 0.4 + (q('frownL') + q('frownR')) * 0.3 + q('pucker') * 0.4);
    return O;
  }
}
