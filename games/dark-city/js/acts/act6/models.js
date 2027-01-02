// Meshes and maps made offline by the scripts in tests/dark-city/act6/.
import * as THREE from '../../vendor/three.js';
import * as assets from '../../core/assets.js';

const undo = (a, n, k) => { const o = new Uint16Array(n); let v = 0; for (let i = 0; i < n; i++) o[i] = v = (v + a[k * n + i]) & 0xffff; return o; };

// One mesh of a bundle as plain arrays.
export function arrays(pk, name) {
  const r = pk.meshes[name];
  if (!r) throw new Error(`no mesh ${name}`);
  const V = pk.v, k = r.k, P = V[k + 'p'], N = V[k + 'n'], U = V[k + 'u'], C = V[k + 'c'], A = V[k + 'a'], I = V[k + 'i'];
  const n = P.length / 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  for (let j = 0; j < 3; j++) { const q = undo(P, n, j); for (let i = 0; i < n; i++) { pos[i * 3 + j] = r.lo[j] + q[i] * r.sc[j]; nor[i * 3 + j] = N[j * n + i] / 127; } }
  let uv = null, col = null, ao = null, idx = I;
  if (U) { uv = new Float32Array(n * 2); for (let j = 0; j < 2; j++) { const q = undo(U, n, j); for (let i = 0; i < n; i++) uv[i * 2 + j] = r.u0[j] + q[i] * r.us[j]; } }
  if (C) { col = new Float32Array(n * 3); for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) col[i * 3 + j] = C[j * n + i] / 255; }
  if (A) { ao = new Float32Array(n); for (let i = 0; i < n; i++) ao[i] = A[i] / 255; }
  if (I instanceof Uint16Array) { idx = new Uint16Array(I.length); let v = 0; for (let i = 0; i < I.length; i++) idx[i] = v = (v + I[i]) & 0xffff; }
  return { ...r, n, pos, nor, uv, col, ao, idx };
}

// o.shade: how far baked occlusion darkens the vertex colours (0 leaves them out).
export function geometry(a, o = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(a.nor, 3));
  if (a.uv) g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
  const k = o.shade ?? 0;
  if (a.col || (a.ao && k)) {
    const c = a.col ? a.col.slice() : new Float32Array(a.n * 3).fill(1);
    if (a.ao && k) for (let i = 0; i < a.n; i++) { const s = 1 - k * (1 - a.ao[i]); c[i * 3] *= s; c[i * 3 + 1] *= s; c[i * 3 + 2] *= s; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  g.setIndex(new THREE.BufferAttribute(a.idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

// Loads a bundle. `get(name)` prefers the lighter twin `name~` on low tiers.
export async function bundle(name, lo = false) {
  const pk = await assets.unpack(await assets.bytes(`act6/${name}.bin`));
  const memo = new Map();
  const pick = n => (lo && pk.meshes[n + '~'] ? n + '~' : n);
  return {
    meta: pk,
    has: n => !!pk.meshes[n],
    names: Object.keys(pk.meshes).filter(n => !n.endsWith('~')),
    arrays(n) { n = pick(n); if (!memo.has(n)) memo.set(n, arrays(pk, n)); return memo.get(n); },
    geo(n, o) { return geometry(this.arrays(n), o); },
  };
}

// A map of our own, freed with the set.
export async function map(D, name, o = {}) {
  const max = o.max ?? [256, 512, 1024, 2048, 2048][D.lv];
  const t = await assets.texture(`act6/${name}.webp`, { ...o, max });
  D.end(() => assets.release(t));
  return t;
}

// A standard material with baked maps: colour, normals and packed occlusion, roughness, metalness.
export function pbr(D, { c, n, m, e, finish = { kind: 'none' }, physical, pom, ...o }) {
  const P = { map: c || null, normalMap: n || null, ...o };
  if (m) Object.assign(P, { aoMap: m, roughnessMap: m, metalnessMap: m, roughness: 1, metalness: 1 });
  if (e) Object.assign(P, { emissiveMap: e, emissive: 0xffffff });
  const mat = physical ? new THREE.MeshPhysicalMaterial({ ...P, ...physical }) : new THREE.MeshStandardMaterial(P);
  mat.userData.finish = finish;
  if (pom && n) mat.userData.pom = { depth: pom, channel: 'b' };
  D.end(() => mat.dispose());
  return mat;
}

// Surroundings for polished things to mirror, built from cards of light in a dark room.
// cards: [{ at: [x, y, z], size: [w, h], color: [r, g, b], bars }] ; returns a filtered environment or null.
export function studio(D, { top = [0.03, 0.03, 0.025], bottom = [0.01, 0.008, 0.006], cards = [], blur = 0.02 } = {}) {
  const r = D.R.renderer;
  if (D.min || !r?.isWebGLRenderer || !THREE.PMREMGenerator) return null;
  const sc = new THREE.Scene(), junk = [];
  const add = (g, c, o = {}) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide, ...o }); junk.push(g, m); const me = new THREE.Mesh(g, m); sc.add(me); return me; };
  const dome = new THREE.SphereGeometry(40, 24, 12), p = dome.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) { const t = Math.min(1, Math.max(0, p.getY(i) / 40 * 1.5 + 0.5)); for (let j = 0; j < 3; j++) col.push(bottom[j] + (top[j] - bottom[j]) * t); }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  add(dome, [1, 1, 1], { vertexColors: true, side: THREE.BackSide });
  for (const c of cards) {
    const [w, h] = c.size, n = c.bars || 1, g = new THREE.Group(); g.position.set(...c.at); g.lookAt(0, 0, 0); if (c.roll) g.rotateZ(c.roll); sc.add(g);
    for (let i = 0; i < n; i++) { const me = add(new THREE.PlaneGeometry(w / n * (n > 1 ? 0.7 : 1), h), c.color); me.position.x = (i + 0.5) / n * w - w / 2; g.add(me); }
  }
  let rt = null;
  try { const pm = new THREE.PMREMGenerator(r); rt = pm.fromScene(sc, blur, 0.1, 100); pm.dispose(); } catch (e) { console.warn('act6 env', e.message); }
  for (const j of junk) j.dispose();
  if (!rt) return null;
  D.end(() => rt.dispose());
  return rt.texture;
}

// Pieces of architecture, each split by finish as `piece/slot`. `stamp(g, piece, slots)` draws one into a Geo
// in its current frame, with its baked occlusion. slots maps a slot to a finish.
export async function pieces(name, lo) {
  const B = await bundle(name, lo), by = {};
  for (const n of B.names) { const [p, s] = n.split('/'); (by[p] ||= []).push([s, n]); }
  return {
    meta: B.meta, B,
    has: p => !!by[p],
    stamp(g, piece, slots, o = {}) {
      const list = by[piece]; if (!list) { console.warn('act6: no piece', piece); return g; }
      const dark = o.dark ?? 0.45, lim = o.lim ?? 0.01;
      for (const [slot, n] of list) {
        const f = slots[slot] ?? slots['*']; if (!f) continue;
        const a = B.arrays(n), { pos, nor, uv, ao, col, idx } = a;
        g.m(f); g._begin();
        const s0 = g.b.k, glow = g.f.glow;
        for (let i = 0; i < a.n; i++) {
          const j = i * 3, v = ao ? ao[i] : 1;
          const k = g.v(pos[j], pos[j + 1], pos[j + 2], nor[j], nor[j + 1], nor[j + 2], uv ? uv[i * 2] + g.ou : 0, uv ? uv[i * 2 + 1] + g.ov : 0, undefined, lim, 0, glow ? 0 : (1 - v) * 0.8, glow ? 1 : 1 - dark * (1 - v));
          if (col) { const c = g.b.c; c[k * 3] *= col[j]; c[k * 3 + 1] *= col[j + 1]; c[k * 3 + 2] *= col[j + 2]; }
        }
        for (let i = 0; i < idx.length; i += 3) g.t(s0 + idx[i], s0 + idx[i + 1], s0 + idx[i + 2]);
      }
      return g;
    },
  };
}

// A kit shared by the places of one set, with helpers to stand its pieces about.
// put(g, piece, x, y, z, yaw | { ry, rx, rz, s }); span(g, piece, a, b, len) stretches a piece drawn along +Y from a to b.
export function kit(D, name) {
  D.kits ||= {};
  return D.kits[name] ||= pieces(name, D.lo).catch(e => { console.warn('act6', name, e?.message || e); return { meta: {}, B: { names: [] }, has: () => false, stamp: g => g }; }).then(K => {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), s = new THREE.Vector3(), p = new THREE.Vector3();
    return slots => ({
      K,
      put(g, piece, x, y, z, t = 0, over) { g.at(x, y, z, t, () => K.stamp(g, piece, over ? { ...slots, ...over } : slots)); return this; },
      span(g, piece, a, b, len = 6, w = 1, over) {
        d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = d.length();
        M.compose(p.set(...a), q.setFromUnitVectors(Y, d.divideScalar(l)), s.set(w, l / len, w));
        g.in(M, () => K.stamp(g, piece, over ? { ...slots, ...over } : slots)); return this;
      },
    });
  });
}
