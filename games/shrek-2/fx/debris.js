// Solid debris: instanced chips, planks and shards, and props broken into tumbling pieces.
import * as THREE from '../vendor/three.module.min.js';
import { body, stepBody, setQuat } from './physics.js';
import { FX_TUNE as T } from './tuning.js';
import { chance, clamp } from './util.js';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), COL = new THREE.Color();

function metric(g, k = 1) {
  g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ax > ay && ax > az ? [p.getZ(i), p.getY(i)] : ay > az ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u * k; uv[i * 2 + 1] = v * k;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.userData.keepUv = true;
  return g;
}
function rockGeo() {
  const g = new THREE.IcosahedronGeometry(0.6, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5, k = 0.75 + 0.4 * (h - Math.floor(h)); p.setXYZ(i, x * k, y * k * 0.8, z * k); }
  return metric(g);
}
function plankGeo() {
  // a board with splintered ends, long axis on X
  const s = new THREE.Shape([[-0.5, -0.3], [-0.38, 0], [-0.48, 0.5], [0.4, 0.5], [0.5, 0.15], [0.36, -0.1], [0.46, -0.5], [-0.42, -0.5]].map(([x, y]) => new THREE.Vector2(x, y)));
  // chamfered edges; the board is stretched along X and squashed in depth, so the chamfer allows for that
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.02, bevelOffset: -0.02, bevelSegments: 1 }).translate(0, 0, -0.35).rotateX(Math.PI / 2);
  return metric(g);
}
function shardGeo() {
  const s = new THREE.Shape([new THREE.Vector2(-0.5, -0.4), new THREE.Vector2(0.5, -0.2), new THREE.Vector2(-0.1, 0.6)]);
  return metric(new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5));
}

const KINDS = {
  rock: { geo: rockGeo, mat: ['rock', { tint: '#ffffff', scale: 0.3, pom: 0 }] },
  plank: { geo: plankGeo, mat: ['wood_rough', { tint: '#e8d8c0', scale: 0.5, pom: 0 }] },
  shard: { geo: shardGeo, mat: ['ceramic', { tint: '#ffffff', rough: 0.15 }] },
  lump: { geo: () => metric(new THREE.IcosahedronGeometry(0.55, 1)), mat: ['gingerbread', { tint: '#ffffff', scale: 0.3, pom: 0 }] },
};

export class Chunks {
  constructor(R, tier, parent) { this.R = R; this.tier = tier; this.parent = parent; this.sets = {}; this.cap = tier.chunks; this.total = 0; }
  set(kind) {
    let s = this.sets[kind]; if (s) return s;
    const K = KINDS[kind] || KINDS.rock, cap = Math.ceil(this.cap * 0.6);
    let mat;
    try { mat = this.R.material(K.mat[0], K.mat[1]); } catch { mat = null; }
    mat ||= new THREE.MeshStandardMaterial({ roughness: 0.8 });
    const mesh = new THREE.InstancedMesh(K.geo(), mat, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.setColorAt(0, COL.setRGB(1, 1, 1)); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = this.tier.shadow; mesh.receiveShadow = true; mesh.name = 'fx:' + kind; mesh.userData.gfx = true; mesh.visible = false;
    this.parent.add(mesh);
    return (s = this.sets[kind] = { mesh, list: [], cap });
  }
  // size: [x, y, z] full extents
  add(kind, p, v, size, c, r, o = {}) {
    const s = this.set(kind);
    if (s.list.length >= s.cap || this.total >= this.cap) { if (!s.list.length) return null; s.list.shift(); this.total--; }
    const sp = o.spin ?? 12, b = body(p, [size[0] / 2, size[1] / 2, size[2] / 2], v, [r.sym(sp), r.sym(sp), r.sym(sp)]);
    Q.setFromAxisAngle(P3.set(...r.dir()), r() * 6.28); setQuat(b, Q.x, Q.y, Q.z, Q.w);
    b.c = c; b.life = (o.life ?? T.chunkRestSec) * r.range(0.7, 1.3); b.g = o.g ?? 1; b.drag = o.drag ?? 0.2;
    s.list.push(b); this.total++; return b;
  }
  step(dt, ground) {
    for (const k in this.sets) {
      const s = this.sets[k], L = s.list; if (!L.length && !s.mesh.count) continue;
      let n = 0;
      for (const b of L) {
        stepBody(b, dt, ground);
        if (b.scale <= 0 || b.y < -500) { this.total--; continue; }
        L[n] = b;
        const e = b.scale;
        M4.compose(P3.set(b.x, b.y, b.z), Q.set(b.qx, b.qy, b.qz, b.qw), S3.set(b.hx * 2 * e, b.hy * 2 * e, b.hz * 2 * e));
        s.mesh.setMatrixAt(n, M4); s.mesh.instanceColor.setXYZ(n, b.c[0], b.c[1], b.c[2]); n++;
      }
      L.length = n; s.mesh.count = n; s.mesh.visible = n > 0;
      s.mesh.instanceMatrix.needsUpdate = true; s.mesh.instanceColor.needsUpdate = true;
    }
  }
  clear() { for (const k in this.sets) { const s = this.sets[k]; s.list.length = 0; s.mesh.count = 0; s.mesh.visible = false; } this.total = 0; }
  dispose() { for (const k in this.sets) { const m = this.sets[k].mesh; m.removeFromParent(); m.geometry.dispose(); m.dispose(); } this.sets = {}; this.total = 0; }
}

// ------------------------------------------------------------------ fracture

const swatches = new WeakMap();
// A small copy of a texture, to read colours from.
function swatch(tex) {
  if (!tex?.image || typeof document === 'undefined') return null;
  if (swatches.has(tex)) return swatches.get(tex);
  let out = null;
  try {
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(tex.image, 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data;
    out = new Float32Array(1024 * 3); for (let i = 0; i < 1024; i++) { COL.setRGB(d[i * 4] / 255, d[i * 4 + 1] / 255, d[i * 4 + 2] / 255, THREE.SRGBColorSpace); out.set([COL.r, COL.g, COL.b], i * 3); }
  } catch { out = null; }
  swatches.set(tex, out); return out;
}

// Gathers an object's triangles in its own frame: 9 floats of position, 9 of normal, 9 of colour, 3 of surface per triangle.
export function gather(obj) {
  obj.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert(), m = new THREE.Matrix4(), nm = new THREE.Matrix3();
  const pos = [], nor = [], col = [], srf = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  let tris = 0;
  const meshes = [];
  obj.traverseVisible(n => { if (n.isMesh && !n.isSkinnedMesh && !n.isInstancedMesh && n.geometry?.attributes.position) { meshes.push(n); tris += (n.geometry.index ? n.geometry.index.count : n.geometry.attributes.position.count) / 3; } });
  const skip = Math.max(1, Math.ceil(tris / T.maxTrisPerProp));
  for (const n of meshes) {
    const g = n.geometry, mat = [].concat(n.material)[0]; if (!mat) continue;
    const glow = mat.isShaderMaterial ? 1 : 0;
    if (mat.userData?.gfx === 'decal' || n.userData?.gfx === 'decal') continue;
    if (glow && mat.transparent) continue;
    if (mat.transparent && mat.opacity < 0.5) continue;
    const A = g.attributes.position, N = g.attributes.normal, Cc = mat.vertexColors ? g.attributes.color : null, UV = g.attributes.uv, I = g.index;
    m.multiplyMatrices(inv, n.matrixWorld); nm.getNormalMatrix(m);
    const base = mat.color ? [mat.color.r, mat.color.g, mat.color.b] : [1, 1, 1];
    const tex = !mat.userData?.lib && mat.map && UV ? swatch(mat.map) : null;
    const rough = mat.roughness ?? 0.7, metal = mat.metalness ?? 0, em = glow ? 2 : mat.emissive && mat.emissiveIntensity > 0 ? Math.min(3, mat.emissiveIntensity * Math.max(mat.emissive.r, mat.emissive.g, mat.emissive.b)) : 0;
    const count = I ? I.count : A.count;
    for (let t = 0; t + 2 < count; t += 3 * skip) {
      const o = pos.length;
      for (let k = 0; k < 3; k++) {
        const i = I ? I.getX(t + k) : t + k;
        P3.fromBufferAttribute(A, i).applyMatrix4(m); pos.push(P3.x, P3.y, P3.z);
        for (let a = 0; a < 3; a++) { const v = pos[pos.length - 3 + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
        if (N) { P3.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(P3.x, P3.y, P3.z); } else nor.push(0, 0, 0);
        let r = base[0], gg = base[1], b = base[2];
        if (Cc) { r *= Cc.getX(i); gg *= Cc.getY(i); b *= Cc.getZ(i); }
        if (tex) { const u = UV.getX(i), v = UV.getY(i), j = ((Math.floor((v - Math.floor(v)) * 31.99)) * 32 + Math.floor((u - Math.floor(u)) * 31.99)) * 3; r *= tex[j]; gg *= tex[j + 1]; b *= tex[j + 2]; }
        col.push(r, gg, b);
      }
      if (!N) {
        const ax = pos[o + 3] - pos[o], ay = pos[o + 4] - pos[o + 1], az = pos[o + 5] - pos[o + 2], bx = pos[o + 6] - pos[o], by = pos[o + 7] - pos[o + 1], bz = pos[o + 8] - pos[o + 2];
        P3.set(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx).normalize();
        for (let k = 0; k < 3; k++) { nor[o + k * 3] = P3.x; nor[o + k * 3 + 1] = P3.y; nor[o + k * 3 + 2] = P3.z; }
      }
      srf.push(rough, metal, em);
    }
  }
  return { pos, nor, col, srf, lo, hi, n: srf.length / 3 };
}

// Splits long triangles so that big flat panels can break apart.
function subdivide(G, maxEdge) {
  const out = { pos: [], nor: [], col: [], srf: [] }, lim = maxEdge * maxEdge;
  const d2 = (a, i, b, j) => (a[i] - b[j]) ** 2 + (a[i + 1] - b[j + 1]) ** 2 + (a[i + 2] - b[j + 2]) ** 2;
  let budget = T.maxTrisPerProp * 1.5;
  const emit = (V, s) => { for (const v of V) { out.pos.push(v[0], v[1], v[2]); out.nor.push(v[3], v[4], v[5]); out.col.push(v[6], v[7], v[8]); } out.srf.push(s[0], s[1], s[2]); budget--; };
  const mid = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  const rec = (V, s, depth) => {
    const e = [d2(V[0], 0, V[1], 0), d2(V[1], 0, V[2], 0), d2(V[2], 0, V[0], 0)], k = e[0] > e[1] ? (e[0] > e[2] ? 0 : 2) : (e[1] > e[2] ? 1 : 2);
    if (e[k] < lim || depth > 7 || budget < 0) return emit(V, s);
    const a = V[k], b = V[(k + 1) % 3], c = V[(k + 2) % 3], m = mid(a, b);
    rec([a, m, c], s, depth + 1); rec([m, b, c], s, depth + 1);
  };
  for (let t = 0; t < G.n; t++) {
    const o = t * 9, P = G.pos;
    if (Math.max(d2(P, o, P, o + 3), d2(P, o + 3, P, o + 6), d2(P, o + 6, P, o)) < lim) {
      for (let i = 0; i < 9; i++) { out.pos.push(P[o + i]); out.nor.push(G.nor[o + i]); out.col.push(G.col[o + i]); }
      out.srf.push(G.srf[t * 3], G.srf[t * 3 + 1], G.srf[t * 3 + 2]); budget--; continue;
    }
    rec([0, 3, 6].map(k => [P[o + k], P[o + k + 1], P[o + k + 2], G.nor[o + k], G.nor[o + k + 1], G.nor[o + k + 2], G.col[o + k], G.col[o + k + 1], G.col[o + k + 2]]), G.srf.slice(t * 3, t * 3 + 3), 0);
  }
  return { ...out, lo: G.lo, hi: G.hi, n: out.srf.length / 3 };
}

// Finds the separate shells of a model by welding shared corners.
function shells(G, tol) {
  const n = G.n, P = G.pos, par = new Int32Array(n), seen = new Map();
  const find = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  for (let t = 0; t < n; t++) {
    par[t] = t;
    for (let k = 0; k < 9; k += 3) {
      const o = t * 9 + k, key = Math.round(P[o] / tol) + ',' + Math.round(P[o + 1] / tol) + ',' + Math.round(P[o + 2] / tol), s = seen.get(key);
      if (s === undefined) seen.set(key, t); else { const a = find(s), b = find(t); if (a !== b) par[b] = a; }
    }
  }
  const id = new Int32Array(n), box = new Map();
  for (let t = 0; t < n; t++) {
    const s = id[t] = find(t); let b = box.get(s); if (!b) box.set(s, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
    for (let k = 0; k < 9; k++) { const v = P[t * 9 + k], a = k % 3; if (v < b[a]) b[a] = v; if (v > b[a + 3]) b[a + 3] = v; }
  }
  return { id, box };
}

// Breaks gathered triangles into about `count` pieces around scattered seeds.
// Small separate parts (wheels, planks, posts) stay whole; large shells are cut.
export function fracture(G, count, seed = 7) {
  const size = [0, 1, 2].map(i => G.hi[i] - G.lo[i]), big = Math.max(...size, 0.01), r = chance(seed);
  const cell = big / Math.cbrt(count) * 0.75, { id, box } = shells(G, big / 2000);
  const whole = { pos: [], nor: [], col: [], srf: [], key: [] }, cutG = { pos: [], nor: [], col: [], srf: [], n: 0 };
  const mid = new Map();
  for (const [s, b] of box) if (Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) < cell * 1.3) mid.set(s, [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2]);
  for (let t = 0; t < G.n; t++) {
    const c = mid.get(id[t]), D = c ? whole : cutG;
    for (let k = 0; k < 9; k++) { D.pos.push(G.pos[t * 9 + k]); D.nor.push(G.nor[t * 9 + k]); D.col.push(G.col[t * 9 + k]); }
    D.srf.push(G.srf[t * 3], G.srf[t * 3 + 1], G.srf[t * 3 + 2]);
    if (c) whole.key.push(c[0], c[1], c[2]); else cutG.n++;
  }
  const S = subdivide(cutG, cell * 0.7), nw = whole.key.length / 3, n = nw + S.n;
  const cen = new Float32Array(n * 3); cen.set(whole.key);
  for (let t = 0; t < S.n; t++) for (let a = 0; a < 3; a++) cen[(nw + t) * 3 + a] = (S.pos[t * 9 + a] + S.pos[t * 9 + 3 + a] + S.pos[t * 9 + 6 + a]) / 3;
  G = { pos: whole.pos.concat(S.pos), nor: whole.nor.concat(S.nor), col: whole.col.concat(S.col), srf: whole.srf.concat(S.srf), lo: G.lo, hi: G.hi, n };
  const P = G.pos;
  // farthest-point seeds
  const seeds = [], dmin = new Float32Array(n).fill(1e18);
  let pick = Math.floor(r() * n);
  for (let s = 0; s < Math.min(count, n); s++) {
    const c = [cen[pick * 3], cen[pick * 3 + 1], cen[pick * 3 + 2]]; seeds.push(c);
    let best = -1;
    for (let t = 0; t < n; t++) { const d = (cen[t * 3] - c[0]) ** 2 + (cen[t * 3 + 1] - c[1]) ** 2 + (cen[t * 3 + 2] - c[2]) ** 2; if (d < dmin[t]) dmin[t] = d; const w = dmin[t] * (0.7 + 0.6 * ((t * 0.618) % 1)); if (w > best) { best = w; pick = t; } }
    if (best <= 0) break;
  }
  const groups = seeds.map(() => ({ tris: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], c: [0, 0, 0] }));
  for (let t = 0; t < n; t++) {
    let bi = 0, bd = 1e18;
    for (let s = 0; s < seeds.length; s++) { const c = seeds[s], d = (cen[t * 3] - c[0]) ** 2 + (cen[t * 3 + 1] - c[1]) ** 2 + (cen[t * 3 + 2] - c[2]) ** 2; if (d < bd) { bd = d; bi = s; } }
    const g = groups[bi]; g.tris.push(t);
    for (let k = 0; k < 9; k++) { const v = P[t * 9 + k], a = k % 3; if (v < g.lo[a]) g.lo[a] = v; if (v > g.hi[a]) g.hi[a] = v; g.c[a] += G.col[t * 9 + k]; }
  }
  const pieces = []; let nv = 0;
  for (const g of groups) if (g.tris.length) {
    g.center = [0, 1, 2].map(a => (g.lo[a] + g.hi[a]) / 2); g.half = [0, 1, 2].map(a => Math.max(0.03, (g.hi[a] - g.lo[a]) / 2));
    g.c = g.c.map(v => v / (g.tris.length * 3)); g.start = nv; g.count = g.tris.length * 3; nv += g.count; pieces.push(g);
  }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), srf = new Float32Array(nv * 4);
  let v = 0;
  pieces.forEach((g, i) => {
    for (const t of g.tris) for (let k = 0; k < 3; k++, v++) {
      for (let a = 0; a < 3; a++) { pos[v * 3 + a] = P[t * 9 + k * 3 + a] - g.center[a]; nor[v * 3 + a] = G.nor[t * 9 + k * 3 + a]; col[v * 3 + a] = G.col[t * 9 + k * 3 + a]; }
      srf[v * 4] = G.srf[t * 3]; srf[v * 4 + 1] = G.srf[t * 3 + 1]; srf[v * 4 + 2] = G.srf[t * 3 + 2]; srf[v * 4 + 3] = i;
    }
    delete g.tris;
  });
  return { pieces, pos, nor, col, srf, size, lo: G.lo, hi: G.hi };
}

const MAXP = 32;
const MOVE_PARS = `attribute vec4 fxS; uniform vec4 fxT[${MAXP}]; uniform vec4 fxQ[${MAXP}]; varying vec3 vFxS; varying vec3 vFxP;
vec3 fxRot(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`;
const MOVE_POS = `{ int i = int(fxS.w + .5); transformed = fxRot(fxQ[i], transformed) * fxT[i].w + fxT[i].xyz; }`;

// All pieces of one broken prop in a single draw; each vertex follows its piece's transform.
export class Wrecks {
  constructor(R, tier, parent) { this.R = R; this.tier = tier; this.parent = parent; this.list = []; this.cache = new Map(); this.live = 0; }

  key(obj) { let first = null; obj.traverse(n => { if (n.isMesh && !first) first = n; }); return first && first.geometry.uuid + ':' + obj.name; }
  pattern(obj) {
    const key = this.key(obj); if (!key) return null;
    let f = this.cache.get(key);
    if (f === null) return null;
    if (!f) {
      const G = gather(obj); if (!G.n) return null;
      const big = Math.max(G.hi[0] - G.lo[0], G.hi[1] - G.lo[1], G.hi[2] - G.lo[2]);
      f = fracture(G, clamp(Math.round(this.tier.perProp * clamp(0.5 + big / 6, 0.6, 1.4)), 4, MAXP));
      const g = f.geo = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(f.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(f.nor, 3));
      g.setAttribute('color', new THREE.BufferAttribute(f.col, 3)); g.setAttribute('fxS', new THREE.BufferAttribute(f.srf, 4));
      this.cache.set(key, f);
    }
    return f;
  }

  // Cuts a pattern ahead of time. True when work was done.
  prepare(obj) { const key = this.key(obj); if (!key || this.cache.has(key)) return false; if (!this.pattern(obj)) this.cache.set(key, null); return true; }

  make(f) {
    const U = { fxGlow: { value: 0 }, fxT: { value: Array.from({ length: MAXP }, () => new THREE.Vector4()) }, fxQ: { value: Array.from({ length: MAXP }, () => new THREE.Vector4(0, 0, 0, 1)) } };
    const hook = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + MOVE_PARS)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = fxRot(fxQ[int(fxS.w + .5)], objectNormal);')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFxP = transformed;\n' + MOVE_POS + '\nvFxS = fxS.xyz;');
    };
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 });
    m.onBeforeCompile = hook; m.customProgramCacheKey = () => 'fxwreck';
    if (this.R.extend) this.R.extend(m, {
      fpars: 'varying vec3 vFxS; varying vec3 vFxP; uniform float fxGlow;',
      color: '{ vec3 q = vFxP * .9; float n = texture2D(s2Noise, q.xy + q.z * .7).g, m = texture2D(s2Noise, q.zy * 3.1 + q.x).r; diffuseColor.rgb *= .78 + .3 * n + .16 * m; if (!gl_FrontFacing) diffuseColor.rgb *= .65; }',
      rough: 'roughnessFactor = vFxS.x;', metal: 'metalnessFactor = vFxS.y;', emit: 'totalEmissiveRadiance += diffuseColor.rgb * (vFxS.z + fxGlow);',
    });
    else m.onBeforeCompile = sh => { hook(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFxS;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFxS.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFxS.y;'); };
    const mesh = new THREE.Mesh(f.geo, m); mesh.frustumCulled = false; mesh.name = 'fx:wreck'; mesh.userData.gfx = true; mesh.receiveShadow = true;
    if (this.tier.shadow) {
      const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
      d.onBeforeCompile = hook; d.customProgramCacheKey = () => 'fxwreckd'; mesh.customDepthMaterial = d; mesh.castShadow = true;
    }
    return { mesh, U };
  }

  // Returns the wreck or null.
  add(obj, o, r) {
    const f = this.pattern(obj); if (!f) return null;
    while (this.list.length && this.live + f.pieces.length > this.tier.pieces) this.drop(this.list[0]);
    obj.updateWorldMatrix(true, false);
    const { mesh, U } = this.make(f), wq = new THREE.Quaternion(), ws = new THREE.Vector3(), wp = new THREE.Vector3();
    obj.matrixWorld.decompose(wp, wq, ws);
    const sc = (ws.x + ws.y + ws.z) / 3, big = Math.max(...f.size) * sc;
    const mid = new THREE.Vector3((f.lo[0] + f.hi[0]) / 2, (f.lo[1] + f.hi[1]) / 2, (f.lo[2] + f.hi[2]) / 2).applyMatrix4(obj.matrixWorld);
    const force = clamp(o.force ?? 6, 2, 20), dir = o.dir || [0, 0, 0], heavy = force > T.heavyForce;
    const from = o.point ? new THREE.Vector3(...o.point) : mid.clone().addScaledVector(new THREE.Vector3(dir[0], 0, dir[2]), -big * 0.4).setY(wp.y + big * 0.1);
    const fl = Math.hypot(dir[0], dir[2]), fx = fl > 0.01 ? dir[0] / fl : 0, fz = fl > 0.01 ? dir[2] / fl : 0;
    const bodies = f.pieces.map(g => {
      const c = new THREE.Vector3(...g.center).applyMatrix4(obj.matrixWorld), out = c.clone().sub(heavy ? mid : from); out.y = Math.max(out.y, 0.2); out.normalize();
      const mass = clamp(Math.max(...g.half) * sc / (big * 0.25), 0.5, 1.5), lift = clamp((c.y - wp.y) / big);
      let v, w;
      if (heavy) {
        // a giant's stomp bursts things outward to the sides and high into the air
        let side = out.x * -fz + out.z * fx; if (Math.abs(side) < 0.15) side = r() < 0.5 ? -0.6 : 0.6;
        // thrown clear of the giant's bulk, so the burst shows from the high camera behind
        const k = (0.8 + Math.sqrt(big) * 0.25) / Math.sqrt(mass), lat = r.range(9, 16) * k * Math.sign(side) * (0.7 + 0.5 * Math.abs(side)), fw = r.range(-6, 8) * k;
        v = fl > 0.01 ? [-fz * lat + fx * fw, 0, fx * lat + fz * fw] : [out.x * 11 * k, 0, out.z * 11 * k];
        v[1] = (r.range(12, 21) + lift * 4) * k; w = 9 / mass;
      } else {
        const sp = (2 + force * 0.5) * (0.7 + Math.sqrt(big) * 0.3) / mass * r.range(0.6, 1.3);
        v = [out.x * sp + dir[0] * force * 0.4, r.range(2, 5) / Math.sqrt(mass) + Math.max(dir[1], 0) * 4, out.z * sp + dir[2] * force * 0.4]; w = 6 / mass;
      }
      const b = body([c.x, c.y, c.z], g.half.map(h => h * sc), v, [r.sym(w), r.sym(w), r.sym(w)]);
      setQuat(b, wq.x, wq.y, wq.z, wq.w); b.sc = sc; b.life = T.restSec * r.range(0.8, 1.2); b.c = g.c; b.g = heavy ? 1.5 : 1; b.grow = heavy ? T.heavyGrow : 1;
      return b;
    });
    // flying wreckage keeps a little light of its own so it reads at night
    if (heavy) U.fxGlow.value = T.heavyGlow;
    const W = { obj, mesh, U, bodies, f, mid: [mid.x, mid.y, mid.z], size: big, base: wp.y };
    this.parent.add(mesh); this.list.push(W); this.live += bodies.length; this.sync(W);
    return W;
  }
  sync(W) { W.bodies.forEach((b, i) => { W.U.fxT.value[i].set(b.x, b.y, b.z, b.sc * b.scale * (b.grow > 1 ? 1 + (b.grow - 1) * Math.min(1, b.age * 5) : 1)); W.U.fxQ.value[i].set(b.qx, b.qy, b.qz, b.qw); }); }
  step(dt, ground, onHit) {
    for (const W of [...this.list]) {
      let alive = false;
      for (const b of W.bodies) { const h = stepBody(b, dt, ground); if (h > 5 && b.hits === 1 && onHit) onHit(b, h); if (b.scale > 0 && b.y > -500) alive = true; }
      if (alive) this.sync(W); else this.drop(W);
    }
  }
  drop(W) {
    const i = this.list.indexOf(W); if (i < 0) return;
    this.list.splice(i, 1); this.live -= W.bodies.length; W.mesh.removeFromParent(); W.mesh.material.dispose(); W.mesh.customDepthMaterial?.dispose();
  }
  remove(obj) { for (const W of [...this.list]) if (W.obj === obj) this.drop(W); }
  clear() { for (const W of [...this.list]) this.drop(W); }
  dispose() { this.clear(); for (const f of this.cache.values()) f?.geo.dispose(); this.cache.clear(); this.seen = null; }
}
