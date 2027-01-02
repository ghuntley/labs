// Assembles a person from a body and a head (tests/cryptonomicon/art/cast_pack.py).
// Any head seats on any body: the neck is drawn out to meet the body's opening.
import * as THREE from '../three.js';
import { loadPack, loadImage, forget } from '../assets.js';
import { imageTex, quality } from '../materials.js';
import { loadShared } from './skin.js';
import { loadGroom } from './hair.js';

const NB = 26, HEAD = 5;
export const CAST = { parts: new Map(), figs: new Map(), tier: null };

const size = () => { const q = quality(); return q.lite ? 256 : q.tex <= 256 ? 512 : q.tex <= 512 ? 768 : 0; };

export function decode(pk) {
  const m = pk.meta, n = m.n;
  const d = { m, n, P: Float32Array.from(pk.i16(m.p), v => v / 32767 * 2), N: Float32Array.from(pk.i8(m.nr), v => v / 127), UV: Float32Array.from(pk.u16(m.uv), v => v / 65535),
    J: pk.u8(m.j).slice(), W: Float32Array.from(pk.u8(m.w), v => v / 255), I: pk.u16(m.i).slice(), A: Float32Array.from(pk.u8(m.a), v => v / 255) };
  if (m.c) {
    d.C = pk.u8(m.c).slice(); d.S = pk.u8(m.s).slice();
    const at = pk.u16(m.si), sd = pk.i8(m.sd); d.nm = at.length; d.K = m.sh.length;
    d.M = new Int32Array(n).fill(-1); at.forEach((v, i) => { d.M[v] = i; });
    d.D = Float32Array.from(sd, v => v / 127 * m.sc);
  }
  return d;
}

// Earrings modelled into a body float beside any other head; drop whatever hangs above the collar.
export function unadorn(d) {
  const y = d.m.J[HEAD * 3 + 1], I = d.I, P = d.P, out = [];
  for (let t = 0; t < I.length; t += 3) if (Math.min(P[I[t] * 3 + 1], P[I[t + 1] * 3 + 1], P[I[t + 2] * 3 + 1]) < y) out.push(I[t], I[t + 1], I[t + 2]);
  if (out.length < I.length) d.I = Uint16Array.from(out);
  return d;
}

function part(name) {
  if (!CAST.parts.has(name)) {
    const p = `cast/${name}`, s = size();
    // the faces of the leads carry larger maps
    const job = loadPack(`${p}.bin`).then(pk => { const big = pk.meta.hero && s > 512; return Promise.all([pk, loadImage(`${p}.webp`, big ? 0 : s), loadImage(`${p}_m.webp`), loadImage(`${p}_n.webp`, big ? 0 : s ? s / 2 + 64 : 0)]); }).then(([pk, img, mask, nrm]) => {
      for (const e of ['.bin', '.webp', '_m.webp', '_n.webp']) forget(p + e);
      const d = decode(pk); if (d.m.f && !d.C) unadorn(d);
      Object.assign(d, { name, users: 0, map: imageTex(img, { repeat: false }), mask: imageTex(mask, { srgb: false, repeat: false }), nrm: imageTex(nrm, { srgb: false, repeat: false }) });
      job.def = d; return d;
    }).catch(e => { CAST.parts.delete(name); throw e; });
    CAST.parts.set(name, job);
  }
  return CAST.parts.get(name);
}

const TAU = Math.PI * 2;
// angle of each seam point about the middle of the neck
function angles(R) {
  let z0 = 9, z1 = -9; for (let i = 2; i < R.length; i += 3) { z0 = Math.min(z0, R[i]); z1 = Math.max(z1, R[i]); }
  const cz = (z0 + z1) / 2, out = []; for (let i = 0; i < R.length; i += 3) out.push(Math.atan2(R[i], R[i + 2] - cz)); return out;
}

// Move a head onto a body and close the seam at the neck.
export function graft(b, h) {
  const J = b.m.J, off = [0, 1, 2].map(k => J[HEAD * 3 + k] - h.m.at[k]);
  const P = h.P.map((v, i) => v + off[i % 3]), JI = h.J.slice(), JW = h.W.slice(), N = h.N.slice();
  if (b.m.src !== h.m.src) {
    const HR = h.m.seam.map((v, i) => v + off[i % 3]), at = i => [b.P[i * 3], b.P[i * 3 + 1], b.P[i * 3 + 2]];
    // rounding can put the point at the back of the neck on either side of the wrap
    const a0 = angles(b.m.seam.flatMap(at)), ord = b.m.seam.map((_, i) => i).sort((p, q) => a0[p] - a0[q]);
    const bi = ord.map(i => b.m.seam[i]), BR = bi.flatMap(at), ba = ord.map(i => a0[i]), ha = angles(HR), nb = ba.length;
    const mv = ha.map((a, k) => {
      let j = ba.findIndex(x => x > a); if (j < 0) j = 0; const i = (j + nb - 1) % nb;
      const span = ((ba[j] - ba[i]) % TAU + TAU) % TAU || 1, t = Math.min(1, (((a - ba[i]) % TAU + TAU) % TAU) / span);
      return { d: [0, 1, 2].map(c => BR[i * 3 + c] + (BR[j * 3 + c] - BR[i * 3 + c]) * t - HR[k * 3 + c]), v: bi[t < 0.5 ? i : j] };
    });
    const acc = new Map();
    for (let i = 0; i < h.n; i++) {
      const f = h.S[i * 2] / 255; if (!f) continue;
      const { d, v } = mv[h.S[i * 2 + 1]];
      for (let c = 0; c < 3; c++) P[i * 3 + c] += d[c] * f;
      // the skin at the seam moves with the body
      acc.clear();
      for (let c = 0; c < 4; c++) {
        const w0 = JW[i * 4 + c] * (1 - f), w1 = b.W[v * 4 + c] * f;
        if (w0 > 0) acc.set(JI[i * 4 + c], (acc.get(JI[i * 4 + c]) || 0) + w0);
        if (w1 > 0) acc.set(b.J[v * 4 + c], (acc.get(b.J[v * 4 + c]) || 0) + w1);
      }
      weights(acc, JI, JW, i);
      for (let c = 0; c < 3; c++) N[i * 3 + c] += (b.N[v * 3 + c] - N[i * 3 + c]) * f * f;
    }
  }
  return { ...h, P, N, J: JI, W: JW, off };
}
function weights(acc, J, W, i) {
  const top = [...acc].sort((p, q) => q[1] - p[1]).slice(0, 4); let sum = 0; for (const t of top) sum += t[1];
  for (let c = 0; c < 4; c++) { const t = top[c]; J[i * 4 + c] = t ? t[0] : 0; W[i * 4 + c] = t ? t[1] / (sum || 1) : 0; }
}

// Split each triangle of the skin in four and round the new points toward the surface the normals describe.
export function subdivide(d, count) {
  const { P, N, UV, J, W, A, C, M, I, n } = d;
  const wid = new Int32Array(n), seen = new Map(); let nw = 0;
  for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 8000)},${Math.round(P[i * 3 + 1] * 8000)},${Math.round(P[i * 3 + 2] * 8000)}`; let w = seen.get(k); if (w === undefined) seen.set(k, w = nw++); wid[i] = w; }
  const WN = new Float32Array(nw * 3), wk = (a, b) => (a < b ? a * nw + b : b * nw + a), uses = new Map();
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) WN[wid[i] * 3 + c] += N[i * 3 + c];
  for (let i = 0; i < nw; i++) { const l = Math.hypot(WN[i * 3], WN[i * 3 + 1], WN[i * 3 + 2]) || 1; for (let c = 0; c < 3; c++) WN[i * 3 + c] /= l; }
  for (let t = 0; t < count; t += 3) for (let e = 0; e < 3; e++) { const k = wk(wid[I[t + e]], wid[I[t + (e + 1) % 3]]); uses.set(k, (uses.get(k) || 0) + 1); }
  const mids = new Map(), ea = [], eb = [], out = [];
  const mid = (a, b) => { const k = a < b ? a * n + b : b * n + a; let v = mids.get(k); if (v === undefined) { v = n + ea.length; mids.set(k, v); ea.push(a); eb.push(b); } return v; };
  for (let t = 0; t < count; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    if (C && (C[a] === 1 || C[a] === 2)) { out.push(a, b, c); continue; }
    const x = mid(a, b), y = mid(b, c), z = mid(c, a); out.push(a, x, z, x, b, y, z, y, c, x, y, z);
  }
  const N2 = n + ea.length, grow = (s, k) => { const o = new s.constructor(N2 * k); o.set(s); return o; };
  const r = { ...d, n: N2, P: grow(P, 3), N: grow(N, 3), UV: grow(UV, 2), J: grow(J, 4), W: grow(W, 4), A: grow(A, 1), solid: out.length };
  if (C) {
    r.C = grow(C, 1); r.M = grow(M, 1); let nm = d.nm;
    for (let i = 0; i < ea.length; i++) r.M[n + i] = M[ea[i]] >= 0 || M[eb[i]] >= 0 ? nm++ : -1;
    r.nm = nm; r.D = new Float32Array(d.K * nm * 3); for (let k = 0; k < d.K; k++) r.D.set(d.D.subarray(k * d.nm * 3, (k + 1) * d.nm * 3), k * nm * 3);
  }
  const acc = new Map();
  for (let i = 0; i < ea.length; i++) {
    const a = ea[i], b = eb[i], v = n + i, na = wid[a] * 3, nb = wid[b] * 3;
    const m = [0, 1, 2].map(c => (P[a * 3 + c] + P[b * 3 + c]) / 2); let o = [0, 0, 0];
    if (uses.get(wk(wid[a], wid[b])) === 2) {
      const dot = (s, q) => (m[0] - P[s * 3]) * WN[q] + (m[1] - P[s * 3 + 1]) * WN[q + 1] + (m[2] - P[s * 3 + 2]) * WN[q + 2], da = dot(a, na), db = dot(b, nb);
      o = [0, 1, 2].map(c => -(da * WN[na + c] + db * WN[nb + c]) * 0.5);
      const L = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]), k = 0.65 * Math.min(1, 0.12 * L / (Math.hypot(...o) || 1)); o = o.map(x => x * k);
    }
    let l = 0; for (let c = 0; c < 3; c++) { r.P[v * 3 + c] = m[c] + o[c]; r.N[v * 3 + c] = N[a * 3 + c] + N[b * 3 + c]; l += r.N[v * 3 + c] ** 2; }
    l = Math.sqrt(l) || 1; for (let c = 0; c < 3; c++) r.N[v * 3 + c] /= l;
    for (let c = 0; c < 2; c++) r.UV[v * 2 + c] = (UV[a * 2 + c] + UV[b * 2 + c]) / 2;
    r.A[v] = (A[a] + A[b]) / 2;
    acc.clear(); for (const s of [a, b]) for (let c = 0; c < 4; c++) { const w = W[s * 4 + c]; if (w > 0) acc.set(J[s * 4 + c], (acc.get(J[s * 4 + c]) || 0) + w / 2); }
    weights(acc, r.J, r.W, v);
    if (C) { r.C[v] = C[a]; const mv = r.M[v]; if (mv >= 0) for (let k = 0; k < d.K; k++) for (const s of [a, b]) if (M[s] >= 0) for (let c = 0; c < 3; c++) r.D[(k * r.nm + mv) * 3 + c] += d.D[(k * d.nm + M[s]) * 3 + c] / 2; }
  }
  r.I = Uint32Array.from([...out, ...I.subarray(count)]);
  return r;
}

function morphTexture(d) {
  const w = 1024, total = d.K * d.nm, h = Math.max(1, Math.ceil(total / w)), px = new Uint16Array(w * h * 4), f = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < total; i++) for (let c = 0; c < 3; c++) px[i * 4 + c] = f(d.D[i * 3 + c]);
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.needsUpdate = true; return t;
}

function assemble(b0, h0, fine, crop) {
  let b = b0, h = graft(b0, h0); h.solid = h.m.opaque;
  if (fine) { if (fine > 1) b = subdivide(b0, b0.I.length); h = subdivide(h, h.solid); }
  const n = b.n + h.n, cat = (k, s) => { const o = new b[k].constructor(n * s); o.set(b[k]); o.set(h[k], b.n * s); return o; };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(cat('P', 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(cat('N', 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(cat('UV', 2), 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(cat('J', 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(cat('W', 4), 4));
  // x: occlusion, y: surface class, z: row in the table of facial shapes
  const info = new Float32Array(n * 3);
  for (let i = 0; i < b.n; i++) { info[i * 3] = b.A[i]; info[i * 3 + 2] = -1; }
  for (let i = 0; i < h.n; i++) { const o = (b.n + i) * 3; info[o] = h.A[i]; info[o + 1] = h.C[i]; info[o + 2] = h.M[i]; }
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 3));
  const hl = crop ? h.solid + h.m.lash : h.I.length, idx = new (n > 65535 ? Uint32Array : Uint16Array)(b.I.length + hl);
  idx.set(b.I); for (let i = 0; i < hl; i++) idx[b.I.length + i] = h.I[i] + b.n;
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.addGroup(0, b.I.length, 0); g.addGroup(b.I.length, hl, 1);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);
  const mv = a => a.map((v, i) => v + h.off[i % 3]), J = [...b.m.J, ...mv(h.m.eyes)], inv = [];
  for (let i = 0; i < NB + 2; i++) inv.push(new THREE.Matrix4().makeTranslation(-J[i * 3], -J[i * 3 + 1], -J[i * 3 + 2]));
  const [hw, top, z0, z1] = h.m.skull;
  if (!h0.morphs) h0.morphs = {};
  const morph = h0.morphs[fine ? 1 : 0] ||= { tex: morphTexture(h), nm: h.nm };
  return { g, J, inv, leg: J[1], female: !!b.m.f, body: b0, head: h0, eye: mv(h.m.eye), lip: mv(h.m.lip), skull: { hw, top: top + h.off[1], z0: z0 + h.off[2], z1: z1 + h.off[2] },
    morph: morph.tex, nm: morph.nm, shapes: h.m.sh, users: 0 };
}

// -> a figure shared by everyone wearing this body and head. Call release() when done with it.
export async function loadFigure(body, head, { fine = false, crop = false, groom = false } = {}) {
  const tier = quality(); if (CAST.tier !== tier) { trim(0); CAST.parts.clear(); CAST.figs.clear(); CAST.tier = tier; }
  if (!tier.lite) loadShared();
  const b = await part(body), hn = head || b.m.head, [h, G] = await Promise.all([part('h_' + hn), groom ? loadGroom(hn) : null]);
  fine = fine === true ? 2 : +fine || 0;
  const key = `${body}|${h.name}|${fine}|${crop ? 1 : 0}|${G ? 1 : 0}`;
  let f = CAST.figs.get(key);
  if (!f) { f = assemble(b, h, fine, crop); f.key = key; f.groom = G; CAST.figs.set(key, f); b.users++; h.users++; }
  f.users++; f.used = performance.now();
  return f;
}
export function release(f) { f.users--; f.used = performance.now(); trim(quality().lite || quality().tex <= 256 ? 8 : 16); }

// Drop the least recently worn figures beyond `keep`.
export function trim(keep) {
  const idle = [...CAST.figs.values()].filter(f => f.users <= 0).sort((a, b) => a.used - b.used);
  while (idle.length > keep) {
    const f = idle.shift(); CAST.figs.delete(f.key); f.g.dispose(); for (const l of Object.values(f.locks || {})) l?.dispose();
    for (const p of [f.body, f.head]) if (--p.users <= 0) {
      if (CAST.parts.get(p.name)?.def === p) CAST.parts.delete(p.name);
      for (const t of [p.map, p.mask, p.nrm]) { t.dispose(); t.image?.close?.(); }
      for (const m of Object.values(p.morphs || {})) m.tex.dispose();
    }
  }
}
