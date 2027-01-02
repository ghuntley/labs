// Builds hair geometry from what tests/blindsight/cast/hair.py grows: an underlayer over the scalp, locks of fine
// strands expanded from centre lines, and loose single strands scattered around those locks.
// aInfo: x along the strand, y layer (0 deep .. 1 outer), z tone, w kind (0 lock, 1 underlayer, 2 loose strand).
import * as THREE from '../three.js';
import { get } from './codec.js';

const COLS = 4, PAD = 0.012;

function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

class Buf {
  constructor() { this.p = []; this.n = []; this.t = []; this.uv = []; this.i = []; this.s = []; this.idx = []; this.low = []; }
  get count() { return this.s.length; }
  v(p, n, t, u, v, a, b, c, d, sw) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.t.push(t.x, t.y, t.z); this.uv.push(u, v); this.i.push(a, b, c, d); this.s.push(sw); }
}

const _p = new THREE.Vector3(), _n = new THREE.Vector3(), _t = new THREE.Vector3(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _q = new THREE.Vector3(), _m = new THREE.Vector3();

export function groom(pk, make, phone) {
  const H = pk.hair, long = H.kind === 'long';
  const cap = { P: get(pk, 'cp'), N: get(pk, 'cn'), T: get(pk, 'ct'), C: get(pk, 'ce'), I: get(pk, 'ci') };
  const K = H.K || 0, P = K ? get(pk, 'hp') : null, N = K ? get(pk, 'hn') : null, W = K ? get(pk, 'hw') : null, I = K ? get(pk, 'hi') : null;
  const locks = [];
  for (let c = 0; c < (H.n || 0); c++) locks.push({ c, col: I[c * 4], layer: I[c * 4 + 1] / 255, tone: I[c * 4 + 2] / 255, sw: I[c * 4 + 3] / 255 });

  const shell = B => {
    const o = B.count;
    for (let i = 0; i < cap.C.length; i++) {
      _p.fromArray(cap.P, i * 3); _n.set(cap.N[i * 3] / 127, cap.N[i * 3 + 1] / 127, cap.N[i * 3 + 2] / 127); _t.set(cap.T[i * 3] / 127, cap.T[i * 3 + 1] / 127, cap.T[i * 3 + 2] / 127);
      B.v(_p, _n, _t, cap.C[i] / 255, 0, 0.4, H.kind === 'crop' ? 0.8 : 0.35, 0.5, 1, 0);
    }
    for (const i of cap.I) { B.idx.push(o + i); B.low.push(o + i); }
  };
  const at = (c, f, out) => { // Catmull-Rom along a centre line
    const x = Math.min(f, 1) * (K - 1), k = Math.min(K - 2, Math.floor(x)), u = x - k;
    const g = j => (c * K + Math.max(0, Math.min(K - 1, j))) * 3, a = g(k - 1), b = g(k), d = g(k + 1), e = g(k + 2);
    const cr = j => 0.5 * (2 * P[b + j] + (P[d + j] - P[a + j]) * u + (2 * P[a + j] - 5 * P[b + j] + 4 * P[d + j] - P[e + j]) * u * u + (3 * P[b + j] - P[a + j] - 3 * P[d + j] + P[e + j]) * u * u * u);
    return out.set(cr(0), cr(1), cr(2));
  };
  const frame = (c, f) => {
    const k = Math.min(K - 1, Math.round(f * (K - 1))), i = (c * K + k) * 3;
    at(c, f, _p); at(c, Math.min(1, f + 0.03), _t).sub(at(c, Math.max(0, f - 0.03), _a)).normalize();
    _n.set(N[i] / 127, N[i + 1] / 127, N[i + 2] / 127).normalize();
    _s.crossVectors(_t, _n); if (_s.lengthSq() < 1e-4) _s.set(1, 0, 0); _s.normalize();
    return W[c * K + k] / 255 * 0.03;
  };
  const lock = (B, L, segs, widen, col, cast) => {
    const o = B.count, flip = (L.tone * 13.7) % 1 > 0.5, u0 = (col + PAD * 4) / COLS, u1 = (col + 1 - PAD * 4) / COLS;
    for (let m = 0; m <= segs; m++) {
      const f = m / segs, w = frame(L.c, f) * widen, v = 1 - PAD - f * (1 - 2 * PAD);
      for (let e = 0; e < 2; e++) {
        const g = e ? 1 : -1;
        _q.copy(_p).addScaledVector(_s, g * w); _m.copy(_n).addScaledVector(_s, g * (long ? 0.25 : 0.1)).normalize();
        B.v(_q, _m, _t, !!e !== flip ? u1 : u0, v, f, L.layer, L.tone, 0, L.sw * f * f);
      }
      if (m < segs) {
        const q = o + m * 2; B.idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
        if (cast && m % 2 === 0) { const r = q + 2 * Math.min(2, segs - m); B.low.push(q, q + 1, r, q + 1, r + 1, r); }
      }
    }
  };
  const strand = (B, L, segs, R) => {
    const o = B.count, off = (R() - 0.5) * 2 * H.spread, lift = R() * H.spread * 0.5, f0 = R() * 0.3, f1 = 0.75 + R() * 0.25, drift = (R() - 0.5) * H.spread * 1.5;
    const w = (long ? 0.0007 : 0.0006) * (0.7 + R() * 0.6), tone = Math.min(1, Math.max(0, L.tone + (R() - 0.5) * 0.5)), ph = R() * 6.28;
    for (let m = 0; m <= segs; m++) {
      const s = m / segs, f = f0 + (f1 - f0) * s; frame(L.c, f);
      _q.copy(_p).addScaledVector(_s, off * (1 - 0.4 * s) + drift * s * s + Math.sin(s * 8 + ph) * H.spread * 0.15).addScaledVector(_n, lift * Math.sin(Math.min(1, s * 1.5) * 1.57) + 0.001);
      for (let e = 0; e < 2; e++) {
        _m.copy(_q).addScaledVector(_s, (e ? 1 : -1) * w * (1 - 0.7 * s));
        B.v(_m, _n, _t, e, s, f, 1, tone, 2, L.sw * f * f);
      }
      if (m < segs) { const q = o + m * 2; B.idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
  };

  const S = Math.max(1, K - 1), outer = locks.filter(l => l.layer > 0.5);
  const level = (pick, segs, widen, solid, loose, cast) => {
    const B = new Buf(); shell(B);
    locks.forEach((l, i) => { if (pick(l, i)) lock(B, l, segs, widen, solid ? 0 : l.col, cast && l.col < 2 && i % (long ? 4 : 10) === 0); });
    const R = rng(7);
    for (let i = 0; i < loose && outer.length; i++) strand(B, outer[Math.floor(R() * outer.length)], long ? 8 : 3, R);
    return make(B);
  };
  const geos = [
    phone ? null : level(() => true, S, 1, false, H.loose || 0, true),
    level((l, i) => l.col < 2 && (l.layer < 0.2 ? i % 3 !== 0 : i % (long ? 2 : 3) === 0), Math.max(3, Math.round(S * 0.6)), 1.4, false, 0, false),
    level((l, i) => long && l.col < 2 && i % (l.layer < 0.2 ? 2 : 5) === 0, Math.max(2, Math.round(S * 0.4)), 1.8, true, 0, false),
  ];
  if (!geos[0]) geos[0] = geos[1];
  return geos;
}
