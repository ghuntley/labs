// Loads packed figures (tests/neuromancer/art/cast) and turns them into skinned geometry.
import * as THREE from '../three.js';
import { loadPack, dropPack, fetchAsset, decodeImage, freeImage, texCfg } from '../assets.js';

export const CASTCFG = { tier: 'high', tex: 2048, data: 1024, sub: true, lod: 0, a2c: true, detail: 2 };
export function configCast(tier, q) {
  if (tier !== CASTCFG.tier) { trimBodies(); BODIES.jobs.clear(); BODIES.defs.clear(); }
  const t = { min: [512, 0, 0, 2, 0], low: [768, 512, 0, 1, 1], medium: [1024, 768, 0, 0, 1], high: [2048, 1536, 1, 0, 2], ultra: [2048, 1536, 1, 0, 2] }[tier] || [1024, 768, 0, 0, 1];
  Object.assign(CASTCFG, { tier, tex: t[0], data: t[1], sub: !!t[2], lod: t[3], detail: t[4], a2c: !!q?.msaa });
}

export const undelta = (a, n, k, T = Int16Array) => { const o = new T(n * k); for (let c = 0; c < k; c++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + a[c * n + i]) & 0xffff; o[i * k + c] = v; } } return o; };
const planar = (a, n, k, T, f = 1) => { const o = new T(n * k); for (let c = 0; c < k; c++) for (let i = 0; i < n; i++) o[i * k + c] = a[c * n + i] * f; return o; };

export function decodeBody(pk) {
  const m = pk.meta, n = m.n;
  const d = {
    m, n, P: Float32Array.from(undelta(pk.i16(m.p), n, 3), v => v / 32767 * 2.5), N: planar(pk.i8(m.nr), n, 3, Float32Array, 1 / 127),
    UV: Float32Array.from(undelta(pk.i16(m.t), n, 2, Uint16Array), v => v / 65535), J: planar(pk.u8(m.j), n, 4, Uint8Array), W: planar(pk.u8(m.w), n, 4, Float32Array, 1 / 255),
    A: planar(pk.u8(m.a), n, 4, Uint8Array), I: undelta(pk.i16(m.i), m.i[1], 1, Uint16Array),
    groups: m.G.map(g => ({ g: g.g, c: g.c, l: g.l })), M: new Int32Array(n).fill(-1), nm: 0, K: m.sh?.length || 0, D: null,
  };
  if (m.si) {
    const at = undelta(pk.i16(m.si), m.si[1], 1, Uint16Array), sd = pk.i8(m.sd), nm = at.length;
    d.nm = nm; d.D = new Float32Array(d.K * nm * 3);
    for (let i = 0; i < nm; i++) d.M[at[i]] = i;
    for (let k = 0; k < d.K; k++) for (let c = 0; c < 3; c++) for (let i = 0; i < nm; i++) d.D[(k * nm + i) * 3 + c] = sd[(k * 3 + c) * nm + i] / 127 * m.sc;
  }
  return d;
}

// Split each triangle of the body and head in four and round the new points off toward the
// surface the normals describe. Original vertices keep their places, so lighter lists still work.
export function subdivide(d) {
  const { P, N, UV, J, W, A, M, I, n } = d;
  const wid = new Int32Array(n), seen = new Map(); let nw = 0;
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(P[i * 3] * 8000)},${Math.round(P[i * 3 + 1] * 8000)},${Math.round(P[i * 3 + 2] * 8000)}`;
    let w = seen.get(k); if (w === undefined) seen.set(k, w = nw++); wid[i] = w;
  }
  const lists = d.groups.filter(g => !g.c && !g.g);
  const WN = new Float32Array(nw * 3), wkey = (a, b) => (a < b ? a * nw + b : b * nw + a), count = new Map();
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) WN[wid[i] * 3 + c] += N[i * 3 + c];
  for (let i = 0; i < nw; i++) { const l = Math.hypot(WN[i * 3], WN[i * 3 + 1], WN[i * 3 + 2]) || 1; for (let c = 0; c < 3; c++) WN[i * 3 + c] /= l; }
  for (const g of lists) { const [o, len] = g.l[0]; for (let t = o; t < o + len; t += 3) for (let e = 0; e < 3; e++) { const k = wkey(wid[I[t + e]], wid[I[t + (e + 1) % 3]]); count.set(k, (count.get(k) || 0) + 1); } }
  const mids = new Map(), ea = [], eb = [], out = [];
  const mid = (a, b) => {
    const k = a < b ? a * n + b : b * n + a; let v = mids.get(k);
    if (v === undefined) { v = n + ea.length; mids.set(k, v); ea.push(a); eb.push(b); }
    return v;
  };
  const fine = new Map();
  for (const g of lists) {
    const [o, len] = g.l[0], start = out.length;
    for (let t = o; t < o + len; t += 3) {
      const a = I[t], b = I[t + 1], c = I[t + 2];
      if (A[a * 4 + 3] < 128) { out.push(a, b, c); continue; }
      const x = mid(a, b), y = mid(b, c), z = mid(c, a); out.push(a, x, z, x, b, y, z, y, c, x, y, z);
    }
    fine.set(g, [I.length + start, out.length - start]);
  }
  const N2 = n + ea.length;
  const grow = (src, k) => { const o = new src.constructor(N2 * k); o.set(src); return o; };
  const r = { ...d, n: N2, P: grow(P, 3), N: grow(N, 3), UV: grow(UV, 2), J: grow(J, 4), W: grow(W, 4), A: grow(A, 4), M: grow(M, 1) };
  let nm = d.nm; for (let i = 0; i < ea.length; i++) r.M[n + i] = M[ea[i]] >= 0 || M[eb[i]] >= 0 ? nm++ : -1;
  if (d.D) { r.D = new Float32Array(d.K * nm * 3); for (let k = 0; k < d.K; k++) r.D.set(d.D.subarray(k * d.nm * 3, (k + 1) * d.nm * 3), k * nm * 3); }
  r.nm = nm;
  const acc = new Map();
  for (let i = 0; i < ea.length; i++) {
    const a = ea[i], b = eb[i], v = n + i, na = wid[a] * 3, nb = wid[b] * 3;
    const mx = (P[a * 3] + P[b * 3]) / 2, my = (P[a * 3 + 1] + P[b * 3 + 1]) / 2, mz = (P[a * 3 + 2] + P[b * 3 + 2]) / 2;
    let ox = 0, oy = 0, oz = 0;
    if (count.get(wkey(wid[a], wid[b])) === 2) {
      const da = (mx - P[a * 3]) * WN[na] + (my - P[a * 3 + 1]) * WN[na + 1] + (mz - P[a * 3 + 2]) * WN[na + 2];
      const db = (mx - P[b * 3]) * WN[nb] + (my - P[b * 3 + 1]) * WN[nb + 1] + (mz - P[b * 3 + 2]) * WN[nb + 2];
      ox = -(da * WN[na] + db * WN[nb]) * 0.5; oy = -(da * WN[na + 1] + db * WN[nb + 1]) * 0.5; oz = -(da * WN[na + 2] + db * WN[nb + 2]) * 0.5;
      const L = Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]), ol = Math.hypot(ox, oy, oz);
      const k = 0.65 * Math.min(1, 0.12 * L / (ol || 1)); ox *= k; oy *= k; oz *= k;
    }
    r.P[v * 3] = mx + ox; r.P[v * 3 + 1] = my + oy; r.P[v * 3 + 2] = mz + oz;
    let l = 0; for (let c = 0; c < 3; c++) { r.N[v * 3 + c] = N[a * 3 + c] + N[b * 3 + c]; l += r.N[v * 3 + c] ** 2; } l = Math.sqrt(l) || 1; for (let c = 0; c < 3; c++) r.N[v * 3 + c] /= l;
    for (let c = 0; c < 2; c++) r.UV[v * 2 + c] = (UV[a * 2 + c] + UV[b * 2 + c]) / 2;
    for (let c = 0; c < 4; c++) r.A[v * 4 + c] = A[a * 4 + c];
    acc.clear();
    for (const s of [a, b]) for (let c = 0; c < 4; c++) { const w = W[s * 4 + c]; if (w > 0) acc.set(J[s * 4 + c], (acc.get(J[s * 4 + c]) || 0) + w / 2); }
    const top = acc.size <= 4 ? [...acc] : [...acc].sort((p, q) => q[1] - p[1]).slice(0, 4); let sum = 0; for (const t of top) sum += t[1];
    top.forEach(([j, w], c) => { r.J[v * 4 + c] = j; r.W[v * 4 + c] = w / sum; });
    const mv = r.M[v];
    if (mv >= 0) for (let k = 0; k < d.K; k++) for (const s of [a, b]) if (M[s] >= 0) for (let c = 0; c < 3; c++) r.D[(k * nm + mv) * 3 + c] += d.D[(k * d.nm + M[s]) * 3 + c] / 2;
  }
  r.I = new Uint32Array(I.length + out.length); r.I.set(I); r.I.set(out, I.length);
  r.groups = d.groups.map(g => ({ ...g, fine: fine.get(g) }));
  return r;
}

function morphTexture(d) {
  if (!d.D) return null;
  const w = 1024, total = d.K * d.nm, h = Math.ceil(total / w), px = new Uint16Array(w * h * 4), f = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < total; i++) for (let c = 0; c < 3; c++) px[i * 4 + c] = f(d.D[i * 3 + c]);
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.needsUpdate = true; return t;
}

// Where the eyes and the front of the mouth lie, measured from the mesh.
export function features(d) {
  const { P, A, J, m, n } = d, jb = m.J, f = { eye: [0, 0, 0], r: 0, mouth: 0, mouthY: 0 };
  let c = 0, sum = 0, e = -1, front = -9;
  for (let i = 0; i < n; i++) {
    const cls = A[i * 4];
    if (cls === 7 && P[i * 3] > 0) { e = J[i * 4]; sum += Math.hypot(P[i * 3] - jb[e * 3], P[i * 3 + 1] - jb[e * 3 + 1], P[i * 3 + 2] - jb[e * 3 + 2]); c++; }
    else if (cls === 8 && P[i * 3 + 2] > front) { front = P[i * 3 + 2]; f.mouthY = P[i * 3 + 1]; }
  }
  if (c > 8) { f.eye = [jb[e * 3], jb[e * 3 + 1], jb[e * 3 + 2]]; f.r = sum / c; }
  if (front > -9) f.mouth = front;
  return f;
}

async function texture(p, srgb, max) {
  const img = await decodeImage(await fetchAsset(p), max), t = new THREE.Texture(img);
  t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = Math.min(4, texCfg.aniso || 1); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
  return t;
}

export const BODIES = { defs: new Map(), jobs: new Map() };

export function loadDef(name, mesh = name) {
  if (!BODIES.jobs.has(name)) {
    const C = CASTCFG, gp = `cast/${mesh}.bin`;
    const job = loadPack(gp).then(pk => {
      // tall atlases (a doubled head) are measured by their width
      const k = pk.meta.tall || 1, lead = pk.meta.lead ? 1.5 : 1, cap = (v, s = 1) => Math.min(4096, Math.round(v * k * s));
      const hi = C.detail > 1 ? lead : 1;
      return Promise.all([pk, texture(`cast/${name}.webp`, true, cap(C.tex, hi)), C.data ? texture(`cast/${name}_n.webp`, false, cap(C.data, hi)) : null, C.data ? texture(`cast/${name}_m.webp`, false, cap(Math.min(1024, C.data))) : null]);
    }).then(([pk, map, nrm, msk]) => {
      dropPack(gp);
      let d = decodeBody(pk); const m = d.m;
      const feat = features(d);
      if (C.sub && m.sub) d = subdivide(d);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(d.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(d.UV, 2));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(d.J, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(d.W, 4));
      g.setAttribute('aInfo', new THREE.BufferAttribute(d.A, 4, true));
      g.setAttribute('aMorph', new THREE.BufferAttribute(Float32Array.from(d.M), 1));
      const def = { name, g, map, nrm, msk, morph: morphTexture(d), nm: d.nm, shapes: m.sh || [], I: d.I, groups: d.groups, geos: new Map(),
        J: Float32Array.from(m.J), leg: m.J[1], female: !!m.f, eye: m.eye, hd: m.hd, dl: m.dl || [0.2, 0.2], meta: m, feat, users: 0 };
      BODIES.defs.set(name, def); return def;
    });
    job.catch(() => BODIES.jobs.delete(name));
    BODIES.jobs.set(name, job);
  }
  return BODIES.jobs.get(name);
}

// Geometry showing the chosen optional groups at one level of detail. Group 0 is opaque, 1 cut-out, 2 glass.
export function geometryFor(def, show = [], lod = 0) {
  const key = show.join(',') + '|' + lod;
  if (def.geos.has(key)) return def.geos.get(key);
  const parts = [[], [], []];
  for (const g of def.groups) if (!g.g || show.includes(g.g)) parts[g.c].push(lod < 0 ? g.fine || g.l[0] : g.l[Math.min(lod, g.l.length - 1)]);
  const total = parts.flat().reduce((s, p) => s + p[1], 0), idx = new (def.g.attributes.position.count > 65535 ? Uint32Array : Uint16Array)(total);
  const g = new THREE.BufferGeometry(); for (const k in def.g.attributes) g.setAttribute(k, def.g.attributes[k]);
  let o = 0;
  parts.forEach((list, i) => { const s = o; for (const [a, len] of list) { idx.set(def.I.subarray(a, a + len), o); o += len; } if (o > s) g.addGroup(s, o - s, i); });
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);
  def.geos.set(key, g); return g;
}

// Release bodies nobody is wearing.
export function trimBodies(keep = new Set()) {
  for (const [name, def] of BODIES.defs) {
    if (def.users > 0 || keep.has(name)) continue;
    for (const g of def.geos.values()) g.dispose();
    for (const t of [def.map, def.nrm, def.msk, def.morph]) if (t) { t.dispose(); freeImage(t.image); }
    BODIES.defs.delete(name); BODIES.jobs.delete(name);
  }
}
