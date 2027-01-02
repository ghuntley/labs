// Models built in Blender (tests/ready-player-one/art). One shared vertex-described material.
import * as THREE from 'three';
import { loadPack } from './assets.js';
import { mat } from './materials.js';

export const KIT = {};
const SQ = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2);

const loaded = {};
export const loadKit = name => loaded[name] ||= readKit(name).catch(e => { delete loaded[name]; throw e; });
async function readKit(name) {
  const pk = await loadPack(`kit/${name}.bin`);
  for (const [k, e] of Object.entries(pk.meta.m)) {
    const raw = pk.u8(e.v), n = raw.length / 20, dv = new DataView(raw.buffer);
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), Q = new Float32Array(n * 4), G = new Uint8Array(n), X = new Uint8Array(n), slot = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const o = i * 20;
      for (let a = 0; a < 3; a++) { P[i * 3 + a] = e.c[a] + dv.getInt16(o + a * 2, true) / 32767 * e.sc; N[i * 3 + a] = dv.getInt8(o + 8 + a) / 127; C[i * 3 + a] = SQ[raw[o + 12 + a]]; }
      for (let a = 0; a < 4; a++) Q[i * 4 + a] = raw[o + 16 + a] / 255;
      G[i] = raw[o + 6]; X[i] = raw[o + 7]; slot[i] = raw[o + 15];
    }
    let K = null, B = null, H = null;
    if (!e.sw) {
      K = new Uint8Array(n * 2); B = new Float32Array(n * 3); H = new Float32Array(n * 3);
      const E = e.e && pk.u8(e.e), over = GRAIN_OF[k];
      for (let i = 0; i < n; i++) {
        let g = grain(raw, i * 20, name); if (over && g) g = over[g] ?? g;
        K[i * 2] = g; K[i * 2 + 1] = X[i];
        if (E && E[i * 5 + 2]) {
          const h = [ext(E[i * 5 + 2]), ext(E[i * 5 + 3]), E[i * 5 + 4] ? ext(E[i * 5 + 4]) : 0], hz = h[2] || h[0];
          B[i * 3] = dv.getInt8(i * 20 + 11) / 127 * h[0]; B[i * 3 + 1] = (E[i * 5] - 128) / 127 * h[1]; B[i * 3 + 2] = (E[i * 5 + 1] - 128) / 127 * hz;
          H.set(h, i * 3);
        }
      }
    }
    KIT[k] = { ...e, name: k, P, N, C, Q, G, X, K, B, H, slot, I: e.w === 2 ? pk.u16(e.i) : pk.u32(e.i), sw: e.sw && pk.u8(e.sw), sj: e.sj && pk.u8(e.sj), geo: {} };
  }
}

const ext = q => 2 ** (q / 16 - 10);
// Models whose finish the general rule misreads: { from: to }.
const SOFT = { 1: 5, 3: 4, 7: 4, 5: 4 }, HIDE = { 1: 5, 7: 5 }, ROCKY = { 1: 3, 4: 3, 5: 3, 7: 3 }, TIMBER = { 5: 1, 7: 1, 3: 1 }, PLAIN = { 1: 7, 3: 7, 4: 7, 5: 7 };
const GRAIN_OF = { tent: SOFT, rug: SOFT, cushion: SOFT, banner: SOFT, bed: { 3: 4, 5: 4, 7: 4 }, bag: HIDE, book: HIDE, scroll: PLAIN, bones: PLAIN, dragonskull: PLAIN, skullitem: PLAIN, mushroom: PLAIN, plant: { 4: 7, 5: 7 }, bonsai: { 4: 7 }, wreath: PLAIN, balloons: PLAIN, pizza: PLAIN, cereal: PLAIN, urn: PLAIN, canopic: PLAIN, pins: PLAIN, tires: PLAIN,
  monolith: ROCKY, obelisk: ROCKY, stalagmite: ROCKY, stonetable: ROCKY, grave: ROCKY, altar: ROCKY, sarcophagus: ROCKY, devilface: ROCKY, disc: ROCKY, guardian: ROCKY, fountain: { 1: 7, 5: 7 }, well: { 5: 3 },
  keg: TIMBER, crate: TIMBER, woodfence: TIMBER, door: { 5: 1, 7: 1 }, coffin: { 5: 1 }, pew: { 5: 1 }, stall: { 5: 1 }, signpost: TIMBER, rope: SOFT, bookshelf: { 5: 7 }, bookwall: { 5: 7 }, crystals: PLAIN, arcade: { 5: 7 } };

/** Which scanned grain a modelled surface wears, read from its colour and finish. See GRAIN in relief.js. */
export function grain(raw, o, pack) {
  const r = raw[o + 12] / 255, g = raw[o + 13] / 255, b = raw[o + 14] / 255, paint = raw[o + 15];
  const rough = raw[o + 16] / 255, metal = raw[o + 17] / 255;
  if (raw[o + 18] > 2 || rough < 0.2) return 0; // light and glass stay clean
  if (metal > 0.15 && metal < 0.5 && rough > 0.75) return 6;
  if (metal >= 0.5 && !(paint && metal < 0.7)) return 2;
  const hi = Math.max(r, g, b), sat = hi ? (hi - Math.min(r, g, b)) / hi : 0;
  if (pack === 'vehicles' || metal > 0.1) return 7;
  if (!paint && r > g && g > b && sat > 0.18 && hi < 0.8 && rough >= 0.5 && rough <= 0.82 && g > r * 0.6) return 1;
  if (rough >= 0.85) return paint || sat > 0.2 ? 4 : hi < 0.3 || (hi > 0.85 && pack !== 'world') ? 7 : 3;
  if (rough >= 0.7) return !paint && sat < 0.15 ? 3 : 5;
  return 7;
}

/** The same model, burnt out: charred and unlit. */
function charred(d) {
  if (d.char) return d.char;
  const g = geometry(d).clone(), C = d.C.slice(), Q = d.Q.slice();
  for (let i = 0; i < C.length; i++) C[i] = C[i] * 0.12 + 0.012;
  for (let i = 0; i < Q.length; i += 4) { Q[i] = 0.9; Q[i + 1] *= 0.3; Q[i + 2] = 0; }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aPrm', new THREE.BufferAttribute(Q, 4));
  return d.char = g;
}
function geometry(d, tag = -1, tint) {
  if (tint === 'char') return charred(d);
  const key = tag + (tint ? JSON.stringify(tint) : '');
  if (d.geo[key]) return d.geo[key];
  let I = d.I, pv = [0, 0, 0];
  if (tag >= 0) { const p = d.parts.find(p => p[0] === tag); if (!p) return null; I = d.I.subarray(p[1], p[1] + p[2]); pv = p[3]; }
  const g = new THREE.BufferGeometry();
  let P = d.P, C = d.C;
  if (pv[0] || pv[1] || pv[2]) { P = P.slice(); for (let i = 0; i < P.length; i += 3) { P[i] -= pv[0]; P[i + 1] -= pv[1]; P[i + 2] -= pv[2]; } }
  if (tint) C = tinted(d, tint);
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.N, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aPrm', new THREE.BufferAttribute(d.Q, 4)); 
  if (d.K) { g.setAttribute('aGrain', new THREE.BufferAttribute(d.K, 2)); g.setAttribute('aBox', new THREE.BufferAttribute(d.B, 3)); g.setAttribute('aHalf', new THREE.BufferAttribute(d.H, 3)); }
  g.setIndex(new THREE.BufferAttribute(I, 1));
  const box = new THREE.Box3(); const v = new THREE.Vector3();
  if (tag < 0) box.set(new THREE.Vector3(...d.lo), new THREE.Vector3(...d.hi)); else for (let i = 0; i < I.length; i += 3) box.expandByPoint(v.fromArray(P, I[i] * 3));
  g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  return d.geo[key] = g;
}
/** tint: {slot: '#rrggbb'} replaces the colour of paintable slots, keeping their shading. */
export function tinted(d, tint) {
  const C = d.C.slice(), cols = {};
  for (const s in tint) cols[s] = new THREE.Color(tint[s]);
  for (let i = 0; i < d.slot.length; i++) { const c = cols[d.slot[i]]; if (c) { const k = d.C[i * 3] * 2; C[i * 3] = c.r * k; C[i * 3 + 1] = c.g * k; C[i * 3 + 2] = c.b * k; } }
  return C;
}
export const kitGeo = (name, tag = -1, tint) => KIT[name] && geometry(KIT[name], tag, tint);

/** A standalone object. Articulated models get one child per part, named p<tag>, pivoting where modelled. */
export function model(name, { tint = null, split = false, shadow = true } = {}) {
  const d = KIT[name], g = new THREE.Group();
  if (!d) { console.warn('missing model', name); return g; }
  const m = mat('prop'); g.userData.def = d;
  const mk = tag => { const me = new THREE.Mesh(geometry(d, tag, tint), m); me.castShadow = shadow; me.receiveShadow = true; return me; };
  if (split && d.parts.length > 1) for (const [t, , , pv] of d.parts) { const me = mk(t); me.position.set(...pv); me.name = 'p' + t; g.add(me); g.userData['p' + t] = me; }
  else g.add(mk(-1));
  return g;
}
