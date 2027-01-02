// Unpacks the prop bundle built in Blender.
import { loadPack, loadImage } from './assets.js';
import { Mesh } from './mesh.js';

export const PROPS = {};
let job = null;

function unplane(b, n, k) { const o = new Uint8Array(n * k); for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) o[i * k + j] = b[j * n + i]; return o.buffer; }

export function unpack(pk) {
  const m = pk.meta, nv = m.nv;
  const P = new Uint16Array(unplane(pk.u8(m.p), nv, 6)), N = new Int8Array(unplane(pk.u8(m.n), nv, 4)), UV = new Uint16Array(unplane(pk.u8(m.uv), nv, 4));
  const C = new Uint8Array(unplane(pk.u8(m.c), nv, 5)), M = new Uint8Array(unplane(pk.u8(m.m), nv, 4)), I = new Uint16Array(unplane(pk.u8(m.i), m.ni, 2));
  for (let i = 1; i < I.length; i++) I[i] = (I[i] + I[i - 1]) & 0xffff;
  for (const k in m.props) {
    const [vo, n, io, ni, nc, lo, ext, ulo, uext] = m.props[k];
    const buf = new ArrayBuffer(n * 32), f = new Float32Array(buf), i8 = new Int8Array(buf), u8 = new Uint8Array(buf), ao = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const s = vo + i;
      for (let a = 0; a < 3; a++) { f[i * 8 + a] = lo[a] + P[s * 3 + a] / 65535 * ext[a]; u8[i * 32 + 24 + a] = C[s * 5 + a]; }
      for (let a = 0; a < 4; a++) { i8[i * 32 + 12 + a] = N[s * 4 + a]; u8[i * 32 + 28 + a] = M[s * 4 + a]; }
      f[i * 8 + 4] = ulo[0] + UV[s * 2] / 65535 * uext[0]; f[i * 8 + 5] = ulo[1] + UV[s * 2 + 1] / 65535 * uext[1];
      u8[i * 32 + 27] = C[s * 5 + 3]; ao[i] = C[s * 5 + 4];
    }
    PROPS[k] = { n, f, i8, u8, ao, idx: I.subarray(io, io + ni), cut: I.subarray(io + ni, io + ni + nc), lo, hi: lo.map((v, a) => v + ext[a]) };
  }
  return PROPS;
}
export function loadProps(R) {
  return (job ||= Promise.all([loadPack('p/props.bin'), loadImage('p/atlas.webp'), R.q.lite ? null : loadImage('p/atlas_n.webp')]).then(([pk, a, n]) => {
    unpack(pk); R.atlas = R.tex(a, { scale: R.q.atlas }); if (n) R.atlasN = R.tex(n, { srgb: false });
  }).catch(e => { job = null; throw e; }));
}
const cache = new Map();
// A standalone GPU mesh for a moving prop.
export function propMesh(R, name, tint) {
  const k = name + (tint || '');
  if (!cache.has(k)) { const p = PROPS[name]; if (!p) { console.warn('missing prop', name); return null; } const m = new Mesh(p.n); if (R.q.surf) m.shaped(0.3); cache.set(k, R.mesh(m.add(p, tint))); }
  return cache.get(k);
}
