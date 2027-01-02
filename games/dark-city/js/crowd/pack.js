// Reads the packs written by tests/dark-city/crowd/art/build.py: bodies at several levels of detail,
// one atlas they share, and their motion as bone transforms.
import * as THREE from '../vendor/three.js';
import * as assets from '../core/assets.js';

function undelta(a, n, k, s, T = Float32Array) {
  const out = new T(n * k);
  for (let c = 0; c < k; c++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + a[c * n + i]) | 0; out[i * k + c] = v * s; } }
  return out;
}
function inter(a, n, k, stride = k, T = a.constructor) {
  const out = new T(n * stride);
  for (let c = 0; c < k; c++) for (let i = 0; i < n; i++) out[i * stride + c] = a[c * n + i];
  return out;
}

// Decodes a pack into plain arrays. Needs no renderer.
export function decode(d) {
  const v = d.v, nb = d.bones.length, B = Object.fromEntries(d.bones.map((b, i) => [b, i]));
  // motion: per frame and bone, a 3x4 transform stored as three rows
  const nf = d.frames, A = v.anim, anim = new Float32Array(nf * nb * 12), acc = new Float64Array(7);
  for (let b = 0; b < nb; b++) {
    const ch = []; for (let c = 0; c < 7; c++) ch.push(undelta(A.subarray((b * 7 + c) * nf, (b * 7 + c + 1) * nf), nf, 1, 1));
    for (let f = 0; f < nf; f++) {
      for (let c = 0; c < 7; c++) acc[c] = ch[c][f];
      let x = acc[0], y = acc[1], z = acc[2], w = acc[3]; const l = 1 / (Math.hypot(x, y, z, w) || 1); x *= l; y *= l; z *= l; w *= l;
      const o = (f * nb + b) * 12, s = 1 / 8000;
      anim[o] = 1 - 2 * (y * y + z * z); anim[o + 1] = 2 * (x * y - z * w); anim[o + 2] = 2 * (x * z + y * w); anim[o + 3] = acc[4] * s;
      anim[o + 4] = 2 * (x * y + z * w); anim[o + 5] = 1 - 2 * (x * x + z * z); anim[o + 6] = 2 * (y * z - x * w); anim[o + 7] = acc[5] * s;
      anim[o + 8] = 2 * (x * z - y * w); anim[o + 9] = 2 * (y * z + x * w); anim[o + 10] = 1 - 2 * (x * x + y * y); anim[o + 11] = acc[6] * s;
    }
  }
  const figs = d.figs.map((F, i) => ({
    ...F, index: i,
    lods: F.lods.map((L, l) => {
      if (!L) return null;
      const k = `${i}.${l}.`, n = L.nv, K = L.k;
      const pos = undelta(v[k + 'p'], n, 3, 1 / 8000), nor = inter(v[k + 'n'], n, 3, 4);
      const uv = new Uint16Array(n * 2);
      for (let c = 0; c < 2; c++) { let a = 0; for (let j = 0; j < n; j++) { a += v[k + 'uv'][c * n + j]; uv[j * 2 + c] = a; } }
      const J = inter(v[k + 'j'], n, K, 4), W = inter(v[k + 'w'], n, K - 1, 4), C = inter(v[k + 'c'], n, 3, 4);
      for (let j = 0; j < n; j++) {
        let s = 0; for (let c = 0; c < K - 1; c++) s += W[j * 4 + c];
        W[j * 4 + K - 1] = Math.max(0, 255 - s);
        // how far this vertex goes with the head
        let h = 0; for (let c = 0; c < 4; c++) { const b = J[j * 4 + c]; if (b === B.head) h += W[j * 4 + c]; }
        C[j * 4 + 3] = Math.min(255, h);
      }
      const I = v[k + 'i'], idx = n > 65535 ? new Uint32Array(L.ni) : new Uint16Array(L.ni);
      let a = 0; for (let j = 0; j < L.ni; j++) { a += I[j]; idx[j] = a; }
      return { n, pos, nor, uv, J, W, C, idx, tris: L.ni / 3, fixed: !!L.fixed };
    }),
  }));
  return { ...d, v: undefined, nb, B, anim, figs };
}

// Bone transforms in a float texture: `per` frames to a row.
export function boneTexture(P) {
  const per = Math.max(1, Math.floor(1020 / (P.nb * 3))), w = per * P.nb * 3, h = Math.ceil(P.frames / per);
  const t = new THREE.DataTexture(P.anim, w, h, THREE.RGBAFormat, THREE.FloatType);
  if (P.anim.length < w * h * 4) { const a = new Float32Array(w * h * 4); a.set(P.anim); t.image.data = a; }
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return { tex: t, per };
}

export function attributes(L) {
  return {
    position: new THREE.BufferAttribute(L.pos, 3), normal: new THREE.BufferAttribute(L.nor, 4, true), uv: new THREE.BufferAttribute(L.uv, 2, true),
    aJ: new THREE.BufferAttribute(L.J, 4), aW: new THREE.BufferAttribute(L.W, 4, true), aC: new THREE.BufferAttribute(L.C, 4, true),
    index: new THREE.BufferAttribute(L.idx, 1),
  };
}

const packs = new Map();
// Loads a pack once. `max` caps the size of its textures.
export function loadPack(name, max = 0) {
  let p = packs.get(name);
  if (!p) {
    const t = (s, srgb) => assets.texture(`crowd/${name}_${s}.webp`, { srgb, flip: false, max });
    p = Promise.all([assets.bytes(`crowd/${name}.bin`).then(assets.unpack), t('c', true), t('n', false), t('m', false)]).then(([d, c, n, m]) => {
      const P = decode(d), bt = boneTexture(P);
      Object.assign(P, { name, maps: { c, n, m }, bones3: bt.tex, per: bt.per });
      for (const F of P.figs) for (const L of F.lods) if (L) L.attr = attributes(L);
      p.done = P; return P;
    });
    p.catch(() => packs.delete(name));
    packs.set(name, p);
  }
  return p;
}
export const loaded = name => packs.get(name)?.done || null;
export function dropPack(name) {
  const p = packs.get(name); if (!p) return; packs.delete(name);
  p.then(P => { for (const k in P.maps) assets.release(P.maps[k]); P.bones3.dispose(); for (const k in P.pulled || {}) P.pulled[k].tex.dispose(); }).catch(() => {});
}

export function levelOf(F, l) { for (let k = Math.min(l, F.lods.length - 1); k >= 0; k--) if (F.lods[k]) return F.lods[k]; return F.lods.find(Boolean); }

// Every figure's mesh at one level in a texture, four texels to a vertex, so that all kinds share one draw.
// Meshes of one fixed build share their triangles; others are laid out corner by corner.
export function pullTable(P, l) {
  P.pulled ||= {};
  if (P.pulled[l]) return P.pulled[l];
  const Ls = P.figs.map(F => levelOf(F, l)), fixed = Ls.every(L => L.fixed && L.n === Ls[0].n && L.idx.length === Ls[0].idx.length);
  const count = Ls.map(L => (fixed ? L.n : L.idx.length)), total = count.reduce((a, b) => a + b, 0), most = Math.max(...count);
  const W = 256, H = Math.ceil(total / W), d = new Float32Array(W * 16 * H), start = [];
  let o = 0;
  Ls.forEach((L, f) => {
    start.push(o);
    for (let i = 0; i < count[f]; i++, o++) {
      const v = fixed ? i : L.idx[i], q = o * 16, w0 = L.W[v * 4], w1 = L.W[v * 4 + 1];
      d[q] = L.pos[v * 3]; d[q + 1] = L.pos[v * 3 + 1]; d[q + 2] = L.pos[v * 3 + 2]; d[q + 3] = L.uv[v * 2] / 65535;
      d[q + 4] = L.nor[v * 4] / 127; d[q + 5] = L.nor[v * 4 + 1] / 127; d[q + 6] = L.nor[v * 4 + 2] / 127; d[q + 7] = L.uv[v * 2 + 1] / 65535;
      d[q + 8] = L.J[v * 4]; d[q + 9] = L.J[v * 4 + 1]; d[q + 10] = w0 / Math.max(1, w0 + w1); d[q + 11] = L.C[v * 4 + 3] / 255;
      d[q + 12] = L.C[v * 4] / 255; d[q + 13] = L.C[v * 4 + 1] / 255; d[q + 14] = L.C[v * 4 + 2] / 255;
    }
  });
  const tex = new THREE.DataTexture(d, W * 4, H, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  // the vertex number rides in `position`
  const ids = new Float32Array(most * 3); for (let i = 0; i < most; i++) ids[i * 3] = i;
  const attr = { position: new THREE.BufferAttribute(ids, 3) };
  if (fixed) attr.index = new THREE.BufferAttribute(Ls[0].idx, 1);
  return (P.pulled[l] = { tex, start, count, attr, tris: fixed ? Ls[0].tris : most / 3, pulled: true });
}
