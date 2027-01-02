// Shared scenery helpers: transforms, Blender props and scanned props.
import { Mesh, MAT, mixc, scalec, rgb, xf, mul34 } from './mesh.js';
import { M4 } from './gl.js';
import { KITS, PROPS } from './manifest.js';
import { loadPack, loadImage } from './assets.js';
import { Recorder, survey } from './relief.js';

export { Mesh, MAT, mixc, scalec, rgb, xf, mul34, M4, PROPS };

// mat4 from translation and y-rotation (then x, z) with scale
export function mat(x, y, z, ry = 0, s = 1, rx = 0, rz = 0, o = new Float32Array(16), sy = s, sz = s) {
  const t = xf(x, y, z, ry, rz, rx, s, sy, sz);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = t[r * 4 + c];
  o[3] = o[7] = o[11] = 0; o[15] = 1; return o;
}
export const norm = v => { const l = Math.hypot(...v) || 1; return v.map(a => a / l); };
export const NEUTRAL = [186, 186, 186]; // tint that leaves raw textures unchanged

// Blender surface class -> world material
const CLASS = ['gloss', 'paint', 'metal', 'chrome', 'rubber', 'cloth', 'glow', 'clear', 'rust', 'fur', 'brass', 'satin', 'trim', 'wood', 'satin', 'paint', 'glow', 'leather', 'paint', 'metal'].map(k => MAT[k]);
const LIB = { props: null, kit: null, job: null };
export const CARDS = KITS.world.cards;

export function decodeProps(pk) {
  const out = {};
  for (const [k, m] of Object.entries(pk.meta.m)) {
    const dv = new DataView(pk.buf, pk.off + m.v[0], m.v[1]), n = m.n;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Uint8Array(n * 6);
    for (let i = 0; i < n; i++) {
      const o = i * 16;
      for (let c = 0; c < 3; c++) { P[i * 3 + c] = dv.getInt16(o + c * 2, true) / 32767 * m.sc; N[i * 3 + c] = dv.getInt8(o + 8 + c) / 127; C[i * 6 + c] = dv.getUint8(o + 12 + c); }
      C[i * 6 + 3] = dv.getUint8(o + 15); C[i * 6 + 4] = dv.getUint8(o + 6); C[i * 6 + 5] = dv.getUint8(o + 7);
    }
    const lod = pk.u16(m.l), map = new Int32Array(n).fill(-1), used = [], li = new Uint16Array(lod.length);
    for (let i = 0; i < lod.length; i++) { const j = lod[i]; if (map[j] < 0) { map[j] = used.length; used.push(j); } li[i] = map[j]; }
    out[k] = { n, P, N, C, idx: pk.u16(m.i), lod: li, used: Uint16Array.from(used) };
  }
  return LIB.props = out;
}
export function decodeKit(pk) {
  const out = {};
  for (const [k, m] of Object.entries(pk.meta.m)) {
    const dv = new DataView(pk.buf, pk.off + m.v[0], m.v[1]), n = m.n;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2), E = new Uint8Array(n * 2);
    for (let i = 0; i < n; i++) {
      const o = i * 16;
      for (let c = 0; c < 3; c++) { P[i * 3 + c] = dv.getInt16(o + c * 2, true) / 32767 * m.sc; N[i * 3 + c] = dv.getInt8(o + 8 + c) / 127; }
      E[i * 2] = dv.getUint8(o + 6); E[i * 2 + 1] = dv.getUint8(o + 7);
      UV[i * 2] = dv.getUint16(o + 12, true) / 65535; UV[i * 2 + 1] = dv.getUint16(o + 14, true) / 65535;
    }
    out[k] = { n, P, N, UV, E, idx: pk.u16(m.i) };
  }
  return LIB.kit = out;
}
export async function loadKit(R) {
  LIB.job ||= Promise.all([loadPack('kit/props.bin').then(decodeProps), loadPack('kit/world.bin').then(decodeKit)]).catch(e => { LIB.job = null; throw e; });
  const rel = !!R.q.relief, opt = p => (rel ? loadImage(p) : null);
  const [, a, n, wt, wn, dc, dn] = await Promise.all([LIB.job, loadImage('kit/world.webp'), R.q.detail ? loadImage('kit/world_n.webp') : null, opt('kit/wear.webp'), opt('kit/wear_n.webp'), opt('kit/decals.webp'), opt('kit/decals_n.webp')]);
  if (rel) {
    const k = R.q.detail > 1 ? 1 : 0.5;
    R.wearT = R.texture(wt, { srgb: false, repeat: 1 }); R.wearN = R.texture(wn, { srgb: false, repeat: 1 });
    R.decals = R.texture(dc, { scale: k }); R.decalsN = R.texture(dn, { srgb: false, scale: k });
  }
  R.atlas = R.texture(a, { scale: R.q.atlas }); R.atlasN = n ? R.texture(n, { srgb: false, scale: Math.max(0.5, R.q.atlas) }) : null;
}
// bounds [x0,y0,z0,x1,y1,z1] of any prop
export function bounds(k) {
  if (PROPS[k]) return PROPS[k];
  const s = KITS.world.models[k]; if (!s) return null;
  return k === 'hlamp' ? [-s[0] / 2, -s[1], -s[2] / 2, s[0] / 2, 0, s[2] / 2] : [-s[0] / 2, 0, -s[2] / 2, s[0] / 2, s[1], s[2] / 2];
}
const SOFT = new Set(['tent', 'banner', 'flagpole']);

// Stamp a prop into a mesh. o: {ry, s, sx, sy, sz, rx, rz, tint (multiplies), dye (replaces tintable parts), glow, lod, ao}
export function put(m, k, x, y, z, o = {}) {
  const A = LIB.props?.[k], K = A ? null : LIB.kit?.[k];
  if (!A && !K) return false;
  const s = o.s || 1;
  m.push(xf(x, y, z, o.ry || 0, o.rz || 0, o.rx || 0, (o.sx || 1) * s, (o.sy || 1) * s, (o.sz || 1) * s));
  const base = m.n, ao = m.ao; m.ao = ao * (o.ao ?? 1); m.aux = 0; m.bone = 0;
  const tint = o.tint ? rgb(o.tint) : null;
  if (A) {
    const dye = o.dye ? rgb(o.dye) : [150, 140, 125], col = [0, 0, 0], g = o.glow ?? 1, gc = o.glowCol ? rgb(o.glowCol) : null;
    const U = o.lod ? A.used : null, cnt = U ? U.length : A.n;
    for (let q = 0; q < cnt; q++) {
      const i = U ? U[q] : q, c = i * 6, cl = A.C[c + 4]; let r = A.C[c], gg = A.C[c + 1], b = A.C[c + 2];
      if (cl >= 18) { r = dye[0]; gg = dye[1]; b = dye[2]; }
      if (tint) { r = r * tint[0] / 255; gg = gg * tint[1] / 255; b = b * tint[2] / 255; }
      m.mat = cl === 18 && SOFT.has(k) ? MAT.cloth : CLASS[cl]; m.em = 0;
      if (cl === 6 || cl === 16) { m.em = (cl === 6 ? 0.6 + A.C[c + 5] / 255 * 2.4 : 1.0) * g; if (gc) [r, gg, b] = gc; if (!g) { m.mat = MAT.satin; r *= 0.4; gg *= 0.4; b *= 0.4; } }
      if (cl === 13) { r = Math.min(255, r * 1.25); gg = Math.min(255, gg * 1.25); b = Math.min(255, b * 1.25); }
      col[0] = r; col[1] = gg; col[2] = b; m.col = col;
      m.v(A.P[i * 3], A.P[i * 3 + 1], A.P[i * 3 + 2], A.N[i * 3], A.N[i * 3 + 1], A.N[i * 3 + 2], 0.35 + 0.65 * A.C[c + 3] / 255);
    }
    const I = o.lod ? A.lod : A.idx; for (let i = 0; i < I.length; i++) m.idx.push(base + I[i]);
    if (m.rec) m.rec.props.push({ m, v0: base, nv: cnt });
  } else {
    m.set(tint ? [tint[0] * 0.73, tint[1] * 0.73, tint[2] * 0.73] : NEUTRAL, MAT.prop, 0, 0);
    if (!m.uv) m.uv = new Float32Array(m.cap * 2);
    for (let i = 0; i < K.n; i++) {
      const e = K.E[i * 2]; m.em = e ? e / 50 * (o.glow ?? 1) : 0; m.bone = K.E[i * 2 + 1];
      const j = m.v(K.P[i * 3], K.P[i * 3 + 1], K.P[i * 3 + 2], K.N[i * 3], K.N[i * 3 + 1], K.N[i * 3 + 2]);
      m.uv[j * 2] = K.UV[i * 2]; m.uv[j * 2 + 1] = K.UV[i * 2 + 1];
    }
    for (let i = 0; i < K.idx.length; i++) m.idx.push(base + K.idx[i]);
  }
  m.ao = ao; m.bone = 0; m.em = 0; m.pop();
  return true;
}
export function propMesh(k, o) {
  const m = new Mesh(1024); m.rec = new Recorder(); put(m, k, 0, 0, 0, o);
  if (m.rec.props.length) survey(m.rec); m.rec = null; return m;
}

// A card centred at x,y,z facing ry, w wide and h tall.
export function card(m, k, x, y, z, w, h, ry = 0, o = {}) {
  const r = Array.isArray(k) ? k : CARDS[k]; if (!r) return;
  const dx = Math.cos(ry) * w / 2, dz = -Math.sin(ry) * w / 2;
  m.set(o.tint || NEUTRAL, o.mat ?? MAT.card, o.em || 0); m.bone = 0;
  m.card([x - dx, y - h / 2, z - dz], [x + dx, y - h / 2, z + dz], [x + dx, y + h / 2, z + dz], [x - dx, y + h / 2, z - dz], o.flip ? [r[2], r[1], r[0], r[3]] : r, [Math.sin(ry), 0, Math.cos(ry)]);
  m.em = 0;
}
