// Builds hair geometry from what tests/blindsight/cast/hair.py grows: an underlayer over the scalp, and either
// thousands of fine strands grown around guide curves (short hair, clouds) or locks of strands expanded from centre
// lines with loose strands over them (long hair).
// aInfo: x along the strand, y layer (0 deep .. 1 outer), z tone, w kind (0 lock, 1 underlayer, 2 strand, 3 metal filament).
// Strands are stored as centre lines; uv.x is their signed half width and the shader turns them to face the eye.
// Each level has a `core` range drawn opaque and, at full detail, a `soft` range blended over it.
import * as THREE from '../three.js';
import { get } from './codec.js';

const COLS = 4, PAD = 0.012;

function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

class Buf {
  constructor() { this.p = []; this.n = []; this.t = []; this.uv = []; this.i = []; this.s = []; this.idx = []; this.soft = []; this.low = []; }
  get count() { return this.s.length; }
  v(p, n, t, u, v, a, b, c, d, sw) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.t.push(t.x, t.y, t.z); this.uv.push(u, v); this.i.push(a, b, c, d); this.s.push(sw); }
}

const _p = new THREE.Vector3(), _n = new THREE.Vector3(), _t = new THREE.Vector3(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _q = new THREE.Vector3(), _m = new THREE.Vector3(), _b = new THREE.Vector3();

export function groom(pk, make, phone) {
  const H = pk.hair, long = H.kind === 'long', cloud = H.kind === 'cloud', crop = H.kind === 'crop';
  const cap = { P: get(pk, 'cp'), N: get(pk, 'cn'), T: get(pk, 'ct'), C: get(pk, 'ce'), I: get(pk, 'ci') };
  const K = H.K || 0, P = K ? get(pk, 'hp') : null, N = K ? get(pk, 'hn') : null, W = K ? get(pk, 'hw') : null, I = K ? get(pk, 'hi') : null;
  const locks = [];
  for (let c = 0; c < (H.n || 0); c++) locks.push({ c, col: I[c * 4], layer: I[c * 4 + 1] / 255, tone: I[c * 4 + 2] / 255, sw: I[c * 4 + 3] / 255 });

  const shell = (B, two) => {
    const o = B.count;
    for (let i = 0; i < cap.C.length; i++) {
      _p.fromArray(cap.P, i * 3); _n.set(cap.N[i * 3] / 127, cap.N[i * 3 + 1] / 127, cap.N[i * 3 + 2] / 127); _t.set(cap.T[i * 3] / 127, cap.T[i * 3 + 1] / 127, cap.T[i * 3 + 2] / 127);
      B.v(_p, _n, _t, cap.C[i] / 255, 0, 0.4, crop ? 1 : H.kind === 'short' ? 0.7 : 0.4, 0.5, 1, 0);
    }
    for (let i = 0; i < cap.I.length; i += 3) {
      const a = cap.I[i], b = cap.I[i + 1], c = cap.I[i + 2], lo = Math.min(cap.C[a], cap.C[b], cap.C[c]), hi = Math.max(cap.C[a], cap.C[b], cap.C[c]);
      if (!two || (!crop && hi > 150)) B.idx.push(o + a, o + b, o + c);
      if (two && (crop || lo < 255)) B.soft.push(o + a, o + b, o + c);
      B.low.push(o + a, o + b, o + c);
    }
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
  const quad = (L, q) => L.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
  const lock = (B, L, segs, widen, col, cast, two) => {
    const o = B.count, flip = (L.tone * 13.7) % 1 > 0.5, u0 = (col + PAD * 4) / COLS, u1 = (col + 1 - PAD * 4) / COLS;
    for (let m = 0; m <= segs; m++) {
      const f = m / segs, w = frame(L.c, f) * widen, v = 1 - PAD - f * (1 - 2 * PAD);
      for (let e = 0; e < 2; e++) {
        const g = e ? 1 : -1;
        _q.copy(_p).addScaledVector(_s, g * w); _m.copy(_n).addScaledVector(_s, g * 0.15).normalize();
        B.v(_q, _m, _t, !!e !== flip ? u1 : u0, v, f, L.layer, L.tone, 0, L.sw * f * f);
      }
      if (m < segs) {
        const q = o + m * 2;
        if (!two || col === 0) quad(B.idx, q);
        if (two) quad(B.soft, q);
        if (cast && m % 2 === 0) { const r = q + 2 * Math.min(2, segs - m); B.low.push(q, q + 1, r, q + 1, r + 1, r); }
      }
    }
  };
  // One strand, or a narrow bundle of a few, following a guide.
  const strand = (B, L, segs, R, o) => {
    const s0 = B.count, sp = o.spread ?? frame(L.c, 0), ang = R() * 6.283, rad = Math.sqrt(R()) * sp;
    const ox = Math.cos(ang) * rad, oy = Math.sin(ang) * rad * (o.flat ?? 0.35) + (o.lift || 0) * R();
    const f0 = (o.f0 || 0) * R(), f1 = 1 - (o.cut ?? 0.25) * R(), dx = (R() - 0.5) * (o.drift || 0), dy = (R() - 0.3) * (o.drift || 0) * 0.5;
    const w = o.w * (0.75 + R() * 0.5), tone = Math.min(1, Math.max(0, L.tone + (R() - 0.5) * 0.4)), ph = R() * 6.28, gather = o.gather ?? 0.4;
    const layer = Math.min(1, Math.max(0, (o.layer ?? L.layer) + (R() - 0.5) * 0.15));
    for (let m = 0; m <= segs; m++) {
      const s = m / segs, f = f0 + (f1 - f0) * s, k = 1 - gather * s; frame(L.c, f);
      _b.crossVectors(_s, _t);
      const wv = o.wave ? Math.sin(s * 9 + ph) * o.wave : 0;
      _q.copy(_p).addScaledVector(_s, ox * k + dx * s * s + wv).addScaledVector(_b, oy * k + dy * s * s + (o.wave ? Math.cos(s * 9 + ph) * o.wave : 0));
      const ww = w * (1 - 0.6 * s * s);
      for (let e = 0; e < 2; e++) B.v(_q, _n, _t, e ? ww : -ww, s, f, layer, tone, o.kind || 2, L.sw * f * f);
      if (m < segs) quad(o.into, s0 + m * 2);
    }
  };

  const S = Math.max(1, K - 1);
  const body = locks.filter(l => l.col === 3), fine = locks.filter(l => l.col === 4), metal = locks.filter(l => l.col === 5);
  const strands = (B, count, segs, w, into, extra = {}) => {
    const R = rng(7);
    for (let i = 0; i < count && body.length; i++) {
      const L = body[Math.min(body.length - 1, Math.floor((i + R()) / count * body.length * (extra.reach || 1)))];
      strand(B, L, segs, R, { w, into, drift: cloud ? 0.02 : 0.003, flat: cloud ? 1 : 0.2, gather: cloud ? 0 : 0.3, wave: cloud ? 0.005 : 0, ...extra });
    }
  };
  const filaments = (B, every, segs, into) => { const R = rng(9); metal.forEach((L, i) => { if (i % every === 0) strand(B, L, segs, R, { w: 0.00035, into, spread: 0, cut: 0, kind: 3 }); }); };

  const geos = [];
  if (long) {
    const outer = locks.filter(l => l.layer > 0.5);
    const level = (pick, segs, widen, solid, loose, two) => {
      const B = new Buf(); shell(B, two);
      locks.forEach((l, i) => { if (pick(l, i)) lock(B, l, segs, widen, solid ? 0 : l.col, two && l.col < 2 && i % 4 === 0, two); });
      const R = rng(7);
      for (let i = 0; i < loose && outer.length; i++) strand(B, outer[Math.floor(R() * outer.length)], 8, R, { w: 0.00045, into: B.soft, spread: H.spread, lift: 0.004, f0: 0.3, drift: 0.014, layer: 1, wave: 0.0012 });
      return make(B);
    };
    geos.push(phone ? null : level(() => true, S, 1, false, H.loose || 0, true),
      level((l, i) => l.col < 2 && (l.layer < 0.2 ? i % 3 !== 0 : i % 2 === 0), Math.max(3, Math.round(S * 0.6)), 1.4, false, 0, false),
      level((l, i) => l.col < 2 && i % (l.layer < 0.2 ? 2 : 5) === 0, Math.max(2, Math.round(S * 0.4)), 1.8, true, 0, false));
  } else if (crop) {
    const B = new Buf(); shell(B, !phone); const C = new Buf(); shell(C, false);
    const g = make(C); geos.push(make(B), g, g);
  } else {
    const n = H.loose || 2000, segs = cloud ? 8 : 4;
    if (phone) geos.push(null);
    else {
      const B = new Buf(); shell(B, true);
      // a share of the deeper strands holds depth, so that what lies behind stays behind
      if (cloud) strands(B, Math.round(n * 0.3), 6, 0.004, B.idx, { reach: 0.7 });
      strands(B, n, segs, cloud ? 0.0016 : 0.001, B.soft);
      const R = rng(5);
      for (const L of fine) for (let j = 0; j < 2; j++) strand(B, L, 2, R, { w: 0.00022, into: B.soft, drift: 0.003, gather: 0, layer: 0.9 });
      filaments(B, 1, 14, B.soft);
      geos.push(make(B));
    }
    const B1 = new Buf(); shell(B1, false); strands(B1, Math.round(n * (cloud ? 0.3 : 0.2)), cloud ? 5 : 3, cloud ? 0.003 : 0.0022, B1.idx, { layer: 0.8 }); filaments(B1, 3, 5, B1.idx);
    const B2 = new Buf(); shell(B2, false); if (cloud) strands(B2, Math.round(n * 0.1), 4, 0.007, B2.idx, { layer: 0.8, drift: 0.005 });
    geos.push(make(B1), make(B2));
  }
  if (!geos[0]) geos[0] = geos[1];
  return geos;
}
