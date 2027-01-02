// Expands static meshes and placed pieces into a few merged vertex buffers.
import * as THREE from '../gfx/three.js';
import { encHdr } from './codec.js';

export const KIND = { 4: 'unlit', 5: 'unlit', 7: 'unlit', 8: 'unlit', 9: 'glass', 10: 'cut', 11: 'leaf', 12: 'decal', 13: 'water', 14: 'add', 15: 'unlit', 17: 'unlit', 22: 'unlit' };
const b8 = v => Math.max(0, Math.min(255, Math.round(v * 255)));
const tint8 = v => b8(Math.sqrt(Math.max(0, v) / 4));
const emit8 = v => b8(Math.sqrt(Math.max(0, v) / 32));
// fast encode through a table indexed by exponent and top mantissa bits
const F = new Float32Array(1), I32 = new Uint32Array(F.buffer), LUT = new Uint8Array(24 * 64);
for (let i = 0; i < LUT.length; i++) { I32[0] = ((i >> 6) + 127 - 14) << 23 | (i & 63) << 17; LUT[i] = encHdr(F[0]); }
function enc(x) { if (!(x > 0.00007)) return 0; if (x >= 63) return 255; F[0] = x; return LUT[(I32[0] >> 17) - ((127 - 14) << 6)]; }

// Resolve a mesh's surface table against the texture bank.
export function surfaces(g, names, bank) {
  return g.surfs.map(s => {
    const t = bank.info.get(names[s[0]]) || { layer: 0, rect: null, e: {} }, mode = s[7];
    return { kind: mode === 13 && s[9] > 0 ? 'clear' : KIND[mode] || 'opaque', layer: t.layer, rect: t.rect, c: [s[1], s[2], s[3]], c8: [tint8(s[1]), tint8(s[2]), tint8(s[3])],
      r: s[4] < 0 ? 255 : Math.round(Math.min(1, s[4]) * 254), m: s[5] < 0 ? 255 : Math.round(Math.min(1, s[5]) * 254), e: s[6], e8: emit8(s[6]), mode, x: [b8(s[8]), b8(s[9]), b8(s[10])] };
  });
}

class Buf {
  constructor(kind, lit, pom) { this.kind = kind; this.lit = lit; this.pom = pom; this.parts = []; this.nv = 0; this.ni = 0; }
}

export class Batcher {
  // over: how far a triangle may reach past its slice before it is kept with the whole track.
  constructor(chunk = 0, slices = 0, over = 0) { this.bufs = new Map(); this.chunk = chunk; this.slices = slices; this.over = over; }
  // Index of the slice along -z that holds z, for tracks.
  slice(z) { return Math.max(0, Math.min(this.slices - 1, Math.floor(-z / this.chunk))); }
  // Key of the slice that holds the triangle at I[i]; 0 keeps it with the whole track.
  sliceKey(P, I, i) {
    const a = P[I[i] * 3 + 2], k = this.slice(a);
    if (this.over) {
      const b = P[I[i + 1] * 3 + 2], c = P[I[i + 2] * 3 + 2];
      if ((k > 0 && -Math.max(a, b, c) < k * this.chunk - this.over) || (k < this.slices - 1 && -Math.min(a, b, c) > (k + 1) * this.chunk + this.over)) return 0;
    }
    return -k - 1;
  }
  buf(kind, lit, cx, cz, grp, pom) {
    if (kind === 'unlit' || kind === 'add') lit = 'nl';
    const ch = this.slices ? (kind !== 'add' && kind !== 'water' && cz !== WHOLE ? this.slice(cz) : -1) : this.chunk && kind !== 'add' ? `${Math.floor(cx / this.chunk)},${Math.floor(cz / this.chunk)}` : '';
    const key = `${kind}|${lit}|${ch}|${grp}`;
    let b = this.bufs.get(key); if (!b) { b = new Buf(kind, lit, false); b.grp = grp; b.slice = ch; this.bufs.set(key, b); }
    if (pom) b.pom = true;
    return b;
  }
  // Split an index list by surface kind (and chunk / group for static meshes).
  split(g, S, I) {
    const out = new Map(), spatial = this.chunk > 0;
    let uniform = !spatial && !g.grp; if (uniform) for (const s of S) if (s.kind !== S[0].kind) { uniform = false; break; }
    if (uniform) return S.length ? [[S[0].kind, 0, 0, 0, I]] : [];
    const sl = this.slices;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i], k = S[g.S[a]].kind, grp = g.grp ? g.grp[a] : 0;
      let cx = 0, cz = 0; if (sl) cz = this.sliceKey(g.P, I, i); else if (spatial) { cx = Math.floor(g.P[a * 3] / this.chunk); cz = Math.floor(g.P[a * 3 + 2] / this.chunk); }
      const key = `${k}|${grp}|${cx}|${cz}`; let l = out.get(key); if (!l) out.set(key, l = { k, grp, cx: (cx + 0.5) * this.chunk, cz: sl && cz === 0 ? WHOLE : (cz + 0.5) * this.chunk, n: 0, I: null, j: 0 }); l.n += 3;
    }
    for (const l of out.values()) l.I = new Uint32Array(l.n);
    if (out.size === 1) { const l = out.values().next().value; return [[l.k, l.grp, l.cx, l.cz, I]]; }
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i], k = S[g.S[a]].kind, grp = g.grp ? g.grp[a] : 0; let cx = 0, cz = 0;
      if (sl) cz = this.sliceKey(g.P, I, i); else if (spatial) { cx = Math.floor(g.P[a * 3] / this.chunk); cz = Math.floor(g.P[a * 3 + 2] / this.chunk); }
      const l = out.get(`${k}|${grp}|${cx}|${cz}`); l.I[l.j++] = a; l.I[l.j++] = I[i + 1]; l.I[l.j++] = I[i + 2];
    }
    return [...out.values()].map(l => [l.k, l.grp, l.cx, l.cz, l.I]);
  }
  // o: { M (12 floats), light: {E,D,S,off} | {sh, sun}, tint, glow, grp, at }
  add(g, S, I, lit, o = {}) {
    const lists = o.lists || this.split(g, S, I);
    for (const [kind, grp, cx, cz, idx] of lists) {
      const b = this.buf(kind, lit, o.at ? o.at[0] : cx, o.at ? o.at[1] : cz, o.grp || grp, !!g.pb && o.pom);
      const sub = compact(g, idx);
      b.parts.push({ g, S, sub, o }); b.nv += sub.map.length; b.ni += idx.length;
      if (this.shells && S.some(s => s.mode === 26)) {
        // fur: the same surface again, layer over layer
        let f = furIdx.get(idx);
        if (!f) { f = []; for (let i = 0; i < idx.length; i += 3) if (S[g.S[idx[i]]].mode === 26) f.push(idx[i], idx[i + 1], idx[i + 2]); f = Uint32Array.from(f); furIdx.set(idx, f); }
        if (!f.length) continue;
        const fb = this.buf('fur', lit, cx, cz, grp || o.grp || 0), fs = compact(g, f);
        for (let k = 0; k <= this.shells; k++) { fb.parts.push({ g, S, sub: fs, o, shell: Math.max(0.004, k / this.shells) }); fb.nv += fs.map.length; fb.ni += f.length; }
      }
    }
  }
  build(material) {
    const out = [];
    for (const b of this.bufs.values()) {
      if (!b.ni) continue;
      const n = b.nv, P = new Float32Array(n * 3), N = new Int8Array(n * 4), UV = new Float32Array(n * 2), C = new Uint8Array(n * 4), Sf = new Uint8Array(n * 4), X = new Uint8Array(n * 4);
      const L = b.lit === 'lm' ? new Uint16Array(n * 2) : null, E = b.lit === 'vl' ? new Uint8Array(n * 4) : null, D = b.lit === 'vl' ? new Int8Array(n * 4) : null;
      const PB = b.pom ? new Float32Array(n * 4) : null;
      const Idx = n > 65535 ? new Uint32Array(b.ni) : new Uint16Array(b.ni);
      let v = 0, ii = 0;
      for (const { g, S, sub, o, shell } of b.parts) {
        const { map, idx } = sub, M = o.M, lt = o.light, tint = o.tint, gk = o.glow ?? 1;
        let nm = null, flip = false;
        if (M) {
          // inverse transpose of the 3x3
          const [a, b_, c, , d, e, f, , h, i, j] = M;
          const A = e * j - f * i, B = f * h - d * j, Cc = d * i - e * h, det = a * A + b_ * B + c * Cc; flip = det < 0;
          nm = [A, B, Cc, c * i - b_ * j, a * j - c * h, b_ * h - a * i, b_ * f - c * e, c * d - a * f, a * e - b_ * d];
        }
        const tc = tint ? S.map(s => [tint8(s.c[0] * tint[0]), tint8(s.c[1] * tint[1]), tint8(s.c[2] * tint[2])]) : null;
        for (let q = 0; q < map.length; q++, v++) {
          const k = map[q], si = g.S[k], s = S[si], k3 = k * 3, v3 = v * 3, v4 = v * 4;
          let x = g.P[k3], y = g.P[k3 + 1], z = g.P[k3 + 2], nx = g.N[k3], ny = g.N[k3 + 1], nz = g.N[k3 + 2];
          if (M) {
            P[v3] = M[0] * x + M[1] * y + M[2] * z + M[3]; P[v3 + 1] = M[4] * x + M[5] * y + M[6] * z + M[7]; P[v3 + 2] = M[8] * x + M[9] * y + M[10] * z + M[11];
            const ax = nm[0] * nx + nm[1] * ny + nm[2] * nz, ay = nm[3] * nx + nm[4] * ny + nm[5] * nz, az = nm[6] * nx + nm[7] * ny + nm[8] * nz, l = 1 / (Math.hypot(ax, ay, az) || 1);
            nx = ax * l; ny = ay * l; nz = az * l;
          } else { P[v3] = x; P[v3 + 1] = y; P[v3 + 2] = z; }
          N[v4] = nx * 127; N[v4 + 1] = ny * 127; N[v4 + 2] = nz * 127; N[v4 + 3] = g.ao ? g.ao[k] >> 1 : 127;
          let u = g.UV[k * 2], w = g.UV[k * 2 + 1];
          if (s.rect) { u = s.rect[0] + u * s.rect[2]; w = s.rect[1] + w * s.rect[3]; }
          UV[v * 2] = u; UV[v * 2 + 1] = w;
          if (g.C) { const t = tint || ONE; C[v4] = tint8(s.c[0] * g.C[k3] * t[0]); C[v4 + 1] = tint8(s.c[1] * g.C[k3 + 1] * t[1]); C[v4 + 2] = tint8(s.c[2] * g.C[k3 + 2] * t[2]); }
          else { const c = tc ? tc[si] : s.c8; C[v4] = c[0]; C[v4 + 1] = c[1]; C[v4 + 2] = c[2]; }
          C[v4 + 3] = gk === 1 ? s.e8 : emit8(s.e * gk);
          Sf[v4] = s.layer; Sf[v4 + 1] = s.r; Sf[v4 + 2] = s.m; Sf[v4 + 3] = s.mode;
          X[v4] = s.x[0]; X[v4 + 1] = s.x[1]; X[v4 + 2] = s.x[2];
          if (shell) {
            // strands rise, then lie over along a slowly wandering comb and sag under their own weight
            const L = s.x[0] / 255 * 0.12, up = L * shell * (1 - 0.3 * shell) + 0.001, lie = L * (s.x[1] / 255) * shell * shell * 1.1;
            const ca = Math.sin(x * 2.3 + z * 1.1) * 1.5 + Math.sin(z * 3.1 - x * 1.7) * 1.2 + Math.sin(y * 9 + x * 7) * 0.5;
            let cx_ = Math.cos(ca) * 0.45 + nx * 1.5, cy_ = -0.9, cz_ = Math.sin(ca) * 0.45 + nz * 1.5; const dn = cx_ * nx + cy_ * ny + cz_ * nz; cx_ -= nx * dn; cy_ -= ny * dn; cz_ -= nz * dn;
            P[v3] += nx * up + cx_ * lie; P[v3 + 1] = Math.max(Math.min(P[v3 + 1], 0.004), P[v3 + 1] + ny * up + cy_ * lie); P[v3 + 2] += nz * up + cz_ * lie;
            X[v4 + 2] = b8(shell);
          }
          if (s.mode === 11 && g.m.b) X[v4 + 2] = s.x[2] * Math.min(1, Math.max(0, (y - g.m.b[0][1]) / Math.max(0.3, g.m.b[1][1] - g.m.b[0][1])));
          if (L) { L[v * 2] = g.lm[k * 2]; L[v * 2 + 1] = g.lm[k * 2 + 1]; }
          if (PB && g.pb) { PB.set(g.pb.subarray(k * 4, k * 4 + 4), v4); X[v4 + 3] = g.pf[k]; }
          if (E) {
            let r, gg, bb, dx, dy, dz, sun = 1;
            if (lt.sh) {
              const h = lt.sh, ao = g.ao ? 0.25 + 0.75 * g.ao[k] / 255 : 1;
              r = Math.max(0, h[0] + h[3] * nx + h[6] * ny + h[9] * nz) * ao; gg = Math.max(0, h[1] + h[4] * nx + h[7] * ny + h[10] * nz) * ao; bb = Math.max(0, h[2] + h[5] * nx + h[8] * ny + h[11] * nz) * ao;
              const c0 = (h[0] + h[1] + h[2]) * 2 + 1e-5; dx = (h[3] + h[4] + h[5]) / c0; dy = (h[6] + h[7] + h[8]) / c0; dz = (h[9] + h[10] + h[11]) / c0; sun = lt.sun ?? 1;
            } else if (lt.E) {
              const a = (g.la[k] + lt.off) * 3, c = (g.lb[k] + lt.off) * 3, t = g.lw[k] / 510, LE = lt.E, LD = lt.D;
              const ao = g.ra ? Math.min(1.4, Math.max(0.5, 0.4 + 0.6 * g.ra[k] / 127.5)) : 1;
              r = (LE[a] + (LE[c] - LE[a]) * t) * ao; gg = (LE[a + 1] + (LE[c + 1] - LE[a + 1]) * t) * ao; bb = (LE[a + 2] + (LE[c + 2] - LE[a + 2]) * t) * ao;
              dx = LD[a] + (LD[c] - LD[a]) * t; dy = LD[a + 1] + (LD[c + 1] - LD[a + 1]) * t; dz = LD[a + 2] + (LD[c + 2] - LD[a + 2]) * t;
              if (lt.S) sun = lt.S[a / 3] + (lt.S[c / 3] - lt.S[a / 3]) * t;
            } else { r = gg = bb = 0.5; dx = dy = dz = 0; }
            E[v4] = enc(r); E[v4 + 1] = enc(gg); E[v4 + 2] = enc(bb); E[v4 + 3] = sun * 255;
            D[v4] = Math.max(-127, Math.min(127, dx * 127)); D[v4 + 1] = Math.max(-127, Math.min(127, dy * 127)); D[v4 + 2] = Math.max(-127, Math.min(127, dz * 127));
          }
        }
        const base = v - map.length;
        if (flip) for (let i = 0; i < idx.length; i += 3) { Idx[ii++] = idx[i] + base; Idx[ii++] = idx[i + 2] + base; Idx[ii++] = idx[i + 1] + base; }
        else for (let i = 0; i < idx.length; i++) Idx[ii++] = idx[i] + base;
      }
      const geo = new THREE.BufferGeometry(), at = (k, a, s, n = false) => geo.setAttribute(k, new THREE.BufferAttribute(a, s, n));
      at('position', P, 3); at('aN', N, 4, true);
      geo.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(N, 4), 3, 0, true)); at('uv', UV, 2); at('aC', C, 4, true); at('aS', Sf, 4, true); at('aX', X, 4, true);
      if (L) at('aL', L, 2, true); if (E) { at('aE', E, 4, true); at('aD', D, 4, true); } if (PB) at('aB', PB, 4);
      geo.setIndex(new THREE.BufferAttribute(Idx, 1)); geo.computeBoundingSphere(); geo.computeBoundingBox();
      const mesh = new THREE.Mesh(geo, material(b.kind, b.lit, b.pom, b.grp)); mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; mesh.userData.kind = b.kind; mesh.userData.grp = b.grp; if (this.slices) mesh.userData.slice = b.slice;
      if (b.kind === 'decal') mesh.renderOrder = 1; if (b.kind === 'glass') mesh.renderOrder = 2; if (b.kind === 'add') mesh.renderOrder = 3;
      if (b.kind === 'water' || b.kind === 'clear') mesh.userData.noRefl = true; if (b.kind === 'clear') mesh.renderOrder = 2;
      out.push(mesh);
    }
    this.bufs.clear();
    return out;
  }
}
const ONE = [1, 1, 1], WHOLE = Infinity;

const cache = new WeakMap(), furIdx = new WeakMap();
function compact(g, I) {
  let c = cache.get(I); if (c) return c;
  const re = new Int32Array(g.n).fill(-1), idx = new Uint32Array(I.length); let n = 0;
  for (let i = 0; i < I.length; i++) { const k = I[i]; if (re[k] < 0) re[k] = n++; idx[i] = re[k]; }
  const map = new Uint32Array(n); for (let i = 0; i < I.length; i++) map[idx[i]] = I[i];
  cache.set(I, c = { map, idx }); return c;
}
