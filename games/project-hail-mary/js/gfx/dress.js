// Dresses a finished set: surveys its floor, bakes the soft occlusion where
// things meet the ground, lays decals and scatters small clutter to suit the place.
import * as THREE from 'three';
import { tex } from './assets.js';
import { patch, pars, atmos, BLANK } from './atmos.js';
import { Solids } from './shape.js';
import { stuffOf } from './surface.js';
import { info, has } from './models.js';
import { rng, hash, clamp, TAU } from '../util.js';

const MEAN = { xenocast: '#857a6c', xenoset: '#7a6c60', cabin: '#b4b4b0', flooring: '#5a5e64', asphalt: '#4d4d4f', basalt: '#453d3b', brick: '#775345', carpet: '#494f5b', ceiling: '#c7c5bf', checker: '#55493d', cinder: '#959591', concrete: '#878581', corrugated: '#8b8f93', deck: '#5b5f63', desert: '#957f5f', grate: '#5f6165', gravel: '#95918b', laminate: '#997f62', leather: '#81211d', linen: '#c7c5bf', lino: '#a99f8b', marble: '#cdc7bd', metal: '#7f8389', oak: '#af8b63', paintmetal: '#95999d', panel: '#6f4933', plaster: '#cfcbc3', plywood: '#775b3c', regolith: '#77675b', rock: '#7d644c', rubber: '#333539', rust: '#997f4f', sand: '#c69f6f', shutter: '#777d81', snow: '#dde2eb', tiger: '#694e3c', tiles: '#a89783', walnut: '#533727', whitetile: '#c6c0b0' };
/** Average colour of a surface key. */
export function meanCol(key) {
  const [n, t, x] = String(key || '').split(':');
  if (MEAN[n]) return new THREE.Color(MEAN[n]).multiply(new THREE.Color(t || '#ffffff'));
  if (n === 'pic') return new THREE.Color('#6a7078').multiply(new THREE.Color(x || '#ffffff'));
  return new THREE.Color(n[0] === '#' ? n : '#777777');
}

// ------------------------------------------------------------------ survey
const _v = new THREE.Vector3();
/** A top-down map of the floor around a point: its height, what it is made of and what stands on it. */
export class Survey {
  constructor(k, cx, cz, span, o = {}) {
    const N = this.N = o.n || 128, u = this.u = k.unit || 1;
    this.k = k; this.cx = cx; this.cz = cz; this.span = span; this.cell = span / N;
    this.y = new Float32Array(N * N).fill(-1e9); this.block = new Float32Array(N * N); this.mat = new Int16Array(N * N).fill(-1); this.keys = [];
    this.cover = new Uint8Array(N * N);
    const keyId = key => { let i = this.keys.indexOf(key); if (i < 0) { i = this.keys.length; this.keys.push(key); } return i; };
    const ref = this.ref = o.y ?? (k.height ? k.height(cx, cz) : 0), step = 0.45 * u;
    const ground = o.ground || k.land;
    if (ground) {
      const id = keyId(o.groundKey || k.landKey || 'dirt');
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = this.X(i), z = this.Z(j);
        if (!o.ground && k.edge && Math.hypot(x, z) > k.edge(Math.atan2(z, x))) continue;
        this.y[j * N + i] = ground(x, z); this.mat[j * N + i] = id;
      }
    }
    const each = (b, fn) => {
      const i0 = Math.max(0, Math.floor((b.min.x - cx) / this.cell + N / 2)), i1 = Math.min(N - 1, Math.floor((b.max.x - cx) / this.cell + N / 2));
      const j0 = Math.max(0, Math.floor((b.min.z - cz) / this.cell + N / 2)), j1 = Math.min(N - 1, Math.floor((b.max.z - cz) / this.cell + N / 2));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * N + i, this.X(i), this.Z(j));
    };
    const solids = k.solids.list.filter(s => s.box.max.x > cx - span / 2 && s.box.min.x < cx + span / 2 && s.box.max.z > cz - span / 2 && s.box.min.z < cz + span / 2 && s.box.min.y < ref + 2.5 * u);
    // floors first: anything broad whose top lies near the walking level
    for (const s of solids) {
      const b = s.box, top = b.max.y, w = Math.min(b.max.x - b.min.x, b.max.z - b.min.z);
      if (w < 1.5 * u || top > ref + step || top < ref - 3 * u) continue;
      const id = keyId(s.tag.key), probe = top - Math.min(0.01, (b.max.y - b.min.y) / 2);
      each(b, (c, x, z) => { if (top >= this.y[c] - 0.02 && Solids.has(s, x, probe, z)) { this.y[c] = top; this.mat[c] = id; } });
    }
    for (const s of solids) {
      const b = s.box;
      if (s.tag.flat) continue;
      each(b, (c, x, z) => {
        const f = this.y[c] > -1e8 ? this.y[c] : ref;
        if (b.max.y <= f + 0.06 * u || b.min.y > f + 1.8 * u) return;
        const lo = Math.max(b.min.y, f) + 0.02, hi = Math.min(b.max.y, f + 1.8 * u) - 0.02;
        if (Solids.has(s, x, (lo + hi) / 2, z) || Solids.has(s, x, lo, z) || Solids.has(s, x, hi, z)) this.block[c] = Math.max(this.block[c], Math.min(b.max.y - f, 4 * u));
      });
    }
    // furniture and other models
    const stand = (name, x, y, z, ry, s, sy = 1) => {
      const e = info(name); if (!e || !e.geo) return;
      const w = (e.hi[0] - e.lo[0]) * s, d = (e.hi[2] - e.lo[2]) * s, h = (e.hi[1] - e.lo[1]) * s * sy;
      if (h < 0.15 * u) return;
      const tree = false, shrink = /chair|table|stool|desk|rack|cart|ladder/.test(name) ? 0.55 : 0.8;
      const ox = (e.lo[0] + e.hi[0]) / 2 * s, oz = (e.lo[2] + e.hi[2]) / 2 * s, co = Math.cos(ry), si = Math.sin(ry);
      const mx = x + ox * co + oz * si, mz = z - ox * si + oz * co, R = Math.hypot(w, d) / 2;
      if (Math.abs(mx - cx) > span / 2 + R || Math.abs(mz - cz) > span / 2 + R) return;
      const hw = Math.max(w / 2 * shrink, this.cell * 0.6), hd = Math.max(d / 2 * shrink, this.cell * 0.6);
      each({ min: { x: mx - R, z: mz - R }, max: { x: mx + R, z: mz + R } }, (c, px, pz) => {
        const f = this.y[c]; if (f < -1e8 || y > f + 0.6 * u || y + h < f) return;
        const dx = px - mx, dz = pz - mz, lx = dx * co - dz * si, lz = dx * si + dz * co;
        if (Math.abs(lx) < hw && Math.abs(lz) < hd) this.block[c] = Math.max(this.block[c], Math.min(h, 4 * u) * (shrink < 0.7 && !tree ? 0.6 : 1));
      });
    };
    for (const p of k.placed) if (p.obj.parent === k.root && p.obj.visible !== false) stand(p.name, p.obj.position.x, p.obj.position.y, p.obj.position.z, p.obj.rotation.y, p.obj.scale.x);
    for (const { name, list } of k.inst.values()) for (const t of list) stand(name, t.x, t.y, t.z, t.ry || 0, t.s || 1);
    for (const m of k.mats || []) {
      const co = Math.cos(m.ry), si = Math.sin(m.ry), R = Math.hypot(m.w, m.d) / 2;
      each({ min: { x: m.x - R, z: m.z - R }, max: { x: m.x + R, z: m.z + R } }, (c, x, z) => { const dx = x - m.x, dz = z - m.z; if (Math.abs(dx * co - dz * si) < m.w / 2 + 0.1 && Math.abs(dx * si + dz * co) < m.d / 2 + 0.1) this.cover[c] = 1; });
    }
    for (const w of k.waters || []) each({ min: { x: w.x - w.r, z: w.z - w.r }, max: { x: w.x + w.r, z: w.z + w.r } }, (c, x, z) => { if (this.y[c] < w.y + 0.05 && Math.hypot(x - w.x, z - w.z) < w.r) this.cover[c] = 2; });
  }
  X(i) { return this.cx + (i + 0.5 - this.N / 2) * this.cell; }
  Z(j) { return this.cz + (j + 0.5 - this.N / 2) * this.cell; }
  at(x, z) { const i = Math.floor((x - this.cx) / this.cell + this.N / 2), j = Math.floor((z - this.cz) / this.cell + this.N / 2); return i < 0 || j < 0 || i >= this.N || j >= this.N ? -1 : j * this.N + i; }
  floor(x, z) { const c = this.at(x, z); return c < 0 || this.y[c] < -1e8 ? null : this.y[c]; }
  key(x, z) { const c = this.at(x, z); return c < 0 || this.mat[c] < 0 ? null : this.keys[this.mat[c]]; }
  /** Is a disc of floor level, bare and unoccupied? */
  clear(x, z, r, o = {}) {
    const y = this.floor(x, z); if (y === null) return false;
    const n = r > this.cell ? 8 : 4;
    for (let i = -1; i < n; i++) {
      const a = i / n * TAU, c = this.at(i < 0 ? x : x + Math.cos(a) * r, i < 0 ? z : z + Math.sin(a) * r);
      if (c < 0 || this.block[c] > 0 || Math.abs(this.y[c] - y) > (o.tol ?? 0.08) * this.u) return false;
      if (this.cover[c] === 2 || (this.cover[c] && !o.rugs)) return false;
    }
    return true;
  }
  /** Distance to the nearest obstacle, up to max. */
  crowd(x, z, max) {
    let best = max; const s = Math.ceil(max / this.cell), c0 = this.at(x, z); if (c0 < 0) return max;
    const i0 = c0 % this.N, j0 = (c0 / this.N) | 0;
    for (let j = -s; j <= s; j++) for (let i = -s; i <= s; i++) {
      const a = i0 + i, b = j0 + j; if (a < 0 || b < 0 || a >= this.N || b >= this.N) continue;
      if (this.block[b * this.N + a] > 0.2 * this.u) best = Math.min(best, Math.hypot(i, j) * this.cell);
    }
    return best;
  }
  /** The commonest floor. */
  main() { const n = {}; for (const m of this.mat) if (m >= 0) n[m] = (n[m] || 0) + 1; const b = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; return b ? this.keys[b[0]] : null; }

  /** Bake contact and ambient occlusion over the floor. */
  occlusion() {
    const N = this.N, src = new Float32Array(N * N), u = this.u;
    for (let c = 0; c < N * N; c++) src[c] = this.block[c] > 0 ? Math.min(1, 0.35 + this.block[c] / u) : 0;
    const blur = (a, r) => {
      r = Math.max(1, Math.round(r)); let s = a, t = new Float32Array(N * N);
      for (let pass = 0; pass < 4; pass++) {
        const o = pass % 2 ? new Float32Array(N * N) : t, horiz = pass % 2 === 0;
        for (let j = 0; j < N; j++) {
          let acc = 0; const at = i => { i = clamp(i, 0, N - 1); return horiz ? s[j * N + i] : s[i * N + j]; };
          for (let i = -r; i <= r; i++) acc += at(i);
          for (let i = 0; i < N; i++) { o[horiz ? j * N + i : i * N + j] = acc / (2 * r + 1); acc += at(i + r + 1) - at(i - r); }
        }
        s = o; t = new Float32Array(N * N);
      }
      return s;
    };
    const tight = blur(src, 0.3 * u / this.cell), wide = blur(src, 1.3 * u / this.cell);
    let y0 = 1e9, y1 = -1e9; for (const y of this.y) if (y > -1e8) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (y0 > y1) return null;
    y0 = Math.max(y0, this.ref - 6 * u) - 0.1; const yr = Math.max(1, Math.min(y1, this.ref + 6 * u) - y0 + 0.2);
    const d = new Uint8Array(N * N * 4);
    for (let c = 0; c < N * N; c++) {
      d[c * 4] = clamp(tight[c] * 1.8, 0, 1) * 255; d[c * 4 + 1] = clamp(wide[c] * 1.6, 0, 1) * 255;
      d[c * 4 + 2] = clamp(((this.y[c] > -1e8 ? this.y[c] : this.ref) - y0) / yr, 0, 1) * 255; d[c * 4 + 3] = 255;
    }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return { tex: t, x: this.cx, z: this.cz, span: this.span, y0, yr };
  }
}

// ------------------------------------------------------------------ decals
export const DECAL = { crack: 0, star: 1, stain: 2, scorch: 3, moss: 4, leaves: 5, puddle: 6, scuff: 7, steps: 8, drain: 9, paint: 10, streak: 11, breach: 12, bill: 13, rust: 14, dust: 15 };
let decalMat = null;
export async function loadDecals() {
  if (decalMat) return decalMat;
  const [a, n] = await Promise.all([tex('decal_a.webp', { repeat: false }), tex('decal_n.webp', { repeat: false, srgb: false })]);
  decalMat ||= patch(new THREE.MeshStandardMaterial({ map: a, normalMap: n, roughnessMap: n, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 'decal', sh => {
    pars(sh, 'vec3 unpackN(vec2 t){ vec2 n = t * 2.0 - 1.0; return vec3(n, sqrt(max(0.0, 1.0 - dot(n, n)))); }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
{ vec2 dc = abs(fract(vMapUv * 4.0) - 0.5); diffuseColor.a *= 1.0 - smoothstep(0.4, 0.48, max(dc.x, dc.y)); }`)
      .replace('#include <roughnessmap_fragment>', 'vec3 dnr = texture2D(roughnessMap, vRoughnessMapUv).xyz; float roughnessFactor = mix(dnr.b, min(dnr.b, 0.3), uAge.y);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(tbn * unpackN(dnr.xy));');
  });
  return decalMat;
}

export class Decals {
  constructor() { this.P = []; this.N = []; this.U = []; this.C = []; this.I = []; this.n = 0; }
  /** A decal centred on c, spanning right (half-width vector) and up. h(x,z) drapes it over the ground. */
  add(kind, c, right, up, o = {}) {
    const id = DECAL[kind], seg = o.h ? 4 : 1, base = this.P.length / 3, nrm = new THREE.Vector3().crossVectors(right, up).normalize();
    const col = new THREE.Color(o.tint || '#ffffff'), a = o.a ?? 1, cu = (id % 4) / 4, cv = 1 - ((id >> 2) + 1) / 4, pad = 0.004;
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const s = i / seg, t = j / seg;
      _v.copy(c).addScaledVector(right, s * 2 - 1).addScaledVector(up, t * 2 - 1);
      if (o.h) _v.y = o.h(_v.x, _v.z) + (o.lift ?? 0.012);
      this.P.push(_v.x, _v.y, _v.z); this.N.push(nrm.x, nrm.y, nrm.z);
      this.U.push(cu + pad + s * (0.25 - 2 * pad), cv + pad + t * (0.25 - 2 * pad)); this.C.push(col.r, col.g, col.b, a);
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const q = base + j * (seg + 1) + i; this.I.push(q, q + 1, q + seg + 2, q, q + seg + 2, q + seg + 1); }
    this.n++;
  }
  ground(kind, x, y, z, size, rot, o = {}) {
    const co = Math.cos(rot) * size / 2, si = Math.sin(rot) * size / 2, l = o.long || 1;
    this.add(kind, new THREE.Vector3(x, y + (o.lift ?? 0.012), z), new THREE.Vector3(co, 0, si), new THREE.Vector3(si * l, 0, -co * l), o);
  }
  wall(kind, x, y, z, nx, nz, w, h, o = {}) {
    this.add(kind, new THREE.Vector3(x + nx * 0.012, y, z + nz * 0.012), new THREE.Vector3(nz * w / 2, 0, -nx * w / 2), new THREE.Vector3(0, h / 2, 0), o);
  }
  build(k) {
    if (!this.n || !decalMat) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 4)); g.setIndex(this.I); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, decalMat); m.receiveShadow = true; m.renderOrder = 1; m.userData.ownGeo = true; m.name = 'decals';
    k.root.add(m); return m;
  }
}

/** Upright faces of the set's walls that look toward a point. */
function wallFaces(k, cx, cz, reach, ref) {
  const out = [], u = k.unit || 1;
  for (const s of k.solids.list) {
    if (s.tag.shape !== 'box' && s.tag.shape !== 'facets') continue;
    const e = s.W.elements; if (Math.abs(e[5]) < 0.99 * Math.hypot(e[4], e[5], e[6])) continue; // upright only
    const sx = Math.hypot(e[0], e[1], e[2]), sy = Math.hypot(e[4], e[5], e[6]), sz = Math.hypot(e[8], e[9], e[10]);
    const H = (s.hi[1] - s.lo[1]) * sy; if (H < 1.6 * u || s.box.min.y > ref + 1.5 * u) continue;
    for (const [ax, sg] of [[0, 1], [0, -1], [2, 1], [2, -1]]) {
      const o = ax === 0 ? 2 : 0, W = (s.hi[o] - s.lo[o]) * (o === 0 ? sx : sz); if (W < 1.5 * u) continue;
      const n = new THREE.Vector3(ax === 0 ? sg : 0, 0, ax === 2 ? sg : 0).transformDirection(s.W), t = new THREE.Vector3(o === 0 ? 1 : 0, 0, o === 2 ? 1 : 0).transformDirection(s.W);
      const c = [(s.lo[0] + s.hi[0]) / 2, (s.lo[1] + s.hi[1]) / 2, (s.lo[2] + s.hi[2]) / 2]; c[ax] = sg > 0 ? s.hi[ax] : s.lo[ax];
      const p = new THREE.Vector3(...c).applyMatrix4(s.W);
      if ((cx - p.x) * n.x + (cz - p.z) * n.z < 0) continue;
      const along = clamp((cx - p.x) * t.x + (cz - p.z) * t.z, -W / 2, W / 2);
      if (Math.hypot(p.x + t.x * along - cx, p.z + t.z * along - cz) > reach) continue;
      out.push({ s, p, n, t, W, y0: s.box.min.y, y1: s.box.max.y, along, key: s.tag.key });
    }
  }
  return out;
}

// ------------------------------------------------------------------ clutter
// Small things are merged into a few shared finishes and coloured per vertex.
const MATTE = '#ffffff', SATIN = '#ffffff:satin', GLOSS = '#ffffff:gloss', METAL = '#ffffff:metal', CLOTH = '#ffffff:cloth';
const lin = (c, k = 1) => { const q = new THREE.Color(c); return [q.r * k, q.g * k, q.b * k]; };
const jit = (r, c, a = 0.2) => lin(c, 1 + r.r(-a, a));

function pebble(r, s, flat = 0.6) {
  const g = new THREE.IcosahedronGeometry(s, 0), P = g.attributes.position, seen = new Map();
  for (let i = 0; i < P.count; i++) {
    const key = `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`;
    if (!seen.has(key)) seen.set(key, r.r(0.75, 1.2));
    const f = seen.get(key); P.setXYZ(i, P.getX(i) * f * 1.2, P.getY(i) * f * flat, P.getZ(i) * f);
  }
  g.computeVertexNormals(); return g;
}
function chip(w, h, d) { return new THREE.BoxGeometry(w, h, d); }
function leaf(s) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-s, 0.01, 0, 0, 0, s * 0.5, s, 0.015, 0, -s, 0.01, 0, s, 0.015, 0, 0, 0, -s * 0.5], 3));
  g.computeVertexNormals(); return g;
}
const turned = (prof, seg = 8) => new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b)), seg);

// Each maker drops one item at (x, y, z). Returns nothing. `tall` items keep off the walking routes.
const ITEMS = {
  pebbles: (k, r, x, y, z, P) => { for (let i = 0, n = 3 + r.i(5); i < n; i++) { const s = r.r(0.025, 0.09); k.add(MATTE, pebble(r, s), { x: x + r.r(-0.4, 0.4), y: y + s * 0.15, z: z + r.r(-0.4, 0.4), ry: r() * 6, col: jit(r, P.stone || '#8a8074'), loose: true, ao: false, cast: false }); } },
  stones: (k, r, x, y, z, P) => { for (let i = 0, n = 1 + r.i(3); i < n; i++) { const s = r.r(0.1, 0.24); k.add(MATTE, pebble(r, s, 0.7), { x: x + r.r(-0.3, 0.3), y: y + s * 0.2, z: z + r.r(-0.3, 0.3), ry: r() * 6, col: jit(r, P.stone || '#8a8074'), loose: true, ao: false }); } },
  twigs: (k, r, x, y, z) => { for (let i = 0, n = 2 + r.i(3); i < n; i++) { const L = r.r(0.25, 0.7), a = r() * 6, px = x + r.r(-0.4, 0.4), pz = z + r.r(-0.4, 0.4); k.add(MATTE, new THREE.CylinderGeometry(0.008, 0.016, L, 4).rotateZ(Math.PI / 2), { x: px, y: y + 0.015, z: pz, ry: a, col: jit(r, '#5a4430'), loose: true, ao: false, cast: false }); k.add(MATTE, new THREE.CylinderGeometry(0.005, 0.01, L * 0.4, 3).rotateZ(Math.PI / 2), { x: px + Math.cos(a) * L * 0.2, y: y + 0.015, z: pz - Math.sin(a) * L * 0.2, ry: a + 0.7, col: jit(r, '#5a4430'), loose: true, ao: false, cast: false }); } },
  leaves: (k, r, x, y, z, P) => { for (let i = 0, n = 6 + r.i(8); i < n; i++) k.add(MATTE, leaf(r.r(0.04, 0.08)), { x: x + r.r(-0.6, 0.6), y: y + 0.012, z: z + r.r(-0.6, 0.6), ry: r() * 6, rx: r.r(-0.2, 0.2), col: jit(r, r.pick(P.leaves || ['#8a5a24', '#a07a2a', '#6a4a22', '#6a6a2a'])), loose: true, ao: false, cast: false }); },
  petals: (k, r, x, y, z) => { for (let i = 0; i < 10; i++) k.add(MATTE, leaf(r.r(0.018, 0.03)), { x: x + r.r(-0.5, 0.5), y: y + 0.01, z: z + r.r(-0.5, 0.5), ry: r() * 6, col: jit(r, r.pick(['#e8b0c0', '#f0e0e0', '#d08090']), 0.1), loose: true, ao: false, cast: false }); },
  shells: (k, r, x, y, z) => { for (let i = 0; i < 4; i++) k.add(SATIN, new THREE.SphereGeometry(r.r(0.02, 0.045), 6, 3, 0, TAU, 0, 1.6).scale(1, 0.5, 1.2), { x: x + r.r(-0.4, 0.4), y, z: z + r.r(-0.4, 0.4), ry: r() * 6, col: jit(r, '#e0d0c0', 0.15), loose: true, ao: false, cast: false }); },
  rubble: (k, r, x, y, z, P) => { for (let i = 0, n = 4 + r.i(6); i < n; i++) { const s = r.r(0.04, 0.16); k.add(MATTE, chip(s * 1.5, s * 0.7, s), { x: x + r.r(-0.45, 0.45), y: y + s * 0.25, z: z + r.r(-0.45, 0.45), ry: r() * 6, rx: r.r(-0.3, 0.3), rz: r.r(-0.3, 0.3), col: jit(r, P.stone || '#7a746c', 0.3), loose: true, ao: false }); } },
  bricks: (k, r, x, y, z) => { for (let i = 0, n = 2 + r.i(4); i < n; i++) k.add(MATTE, chip(r.r(0.12, 0.22), 0.07, 0.1), { x: x + r.r(-0.35, 0.35), y: y + 0.035 + (i > 3 ? 0.07 : 0), z: z + r.r(-0.35, 0.35), ry: r() * 6, col: jit(r, '#8a4a36', 0.25), loose: true, ao: false }); },
  planks: (k, r, x, y, z, P) => { for (let i = 0, n = 1 + r.i(3); i < n; i++) k.add(MATTE, chip(r.r(0.5, 1.2), 0.03, r.r(0.1, 0.16)), { x: x + r.r(-0.2, 0.2), y: y + 0.02 + i * 0.03, z: z + r.r(-0.2, 0.2), ry: r() * 6, col: jit(r, P.wood || '#7a6048'), loose: true, ao: false }); },
  paper: (k, r, x, y, z) => { for (let i = 0, n = 2 + r.i(4); i < n; i++) { const g = new THREE.PlaneGeometry(0.21, 0.29, 2, 2).rotateX(-Math.PI / 2), p = g.attributes.position; for (let v = 0; v < p.count; v++) p.setY(v, r() * 0.025); g.computeVertexNormals(); k.add(MATTE, g, { x: x + r.r(-0.5, 0.5), y: y + 0.008, z: z + r.r(-0.5, 0.5), ry: r() * 6, col: jit(r, '#8c8474', 0.2), loose: true, ao: false, cast: false }); } },
  litter: (k, r, x, y, z) => { ITEMS.paper(k, r, x, y, z); for (let i = 0; i < 3; i++) k.add(METAL, new THREE.CylinderGeometry(0.033, 0.033, 0.12, 7).rotateZ(Math.PI / 2), { x: x + r.r(-0.5, 0.5), y: y + 0.033, z: z + r.r(-0.5, 0.5), ry: r() * 6, col: jit(r, r.pick(['#a03030', '#3060a0', '#a0a0a0', '#40804a'])), loose: true, ao: false, cast: false }); },
  bottles: (k, r, x, y, z) => { for (let i = 0, n = 1 + r.i(3); i < n; i++) { const lie = r() < 0.5; k.add(GLOSS, turned([[0, 0], [0.04, 0], [0.04, 0.18], [0.015, 0.24], [0.015, 0.3], [0, 0.3]], 7), { x: x + r.r(-0.2, 0.2), y: y + (lie ? 0.04 : 0), z: z + r.r(-0.2, 0.2), ry: r() * 6, rz: lie ? Math.PI / 2 : 0, col: jit(r, r.pick(['#2a4a2a', '#5a3a1a', '#6a7a80'])), loose: true, ao: false }); } },
  books: (k, r, x, y, z) => { let h = 0; const a = r() * 6; for (let i = 0, n = 2 + r.i(4); i < n; i++) { const t = r.r(0.03, 0.06), w = r.r(0.2, 0.28), d = w * 0.72, q = a + r.r(-0.3, 0.3); k.add(SATIN, chip(w, t, d), { x, y: y + h + t / 2, z, ry: q, col: jit(r, r.pick(['#6a2020', '#20402e', '#20304a', '#6a5028', '#3a2a20'])), loose: true, ao: false }); k.add(MATTE, chip(w * 0.96, t * 0.7, d * 0.96), { x: x + Math.cos(q) * 0.008, y: y + h + t / 2, z: z - Math.sin(q) * 0.008, ry: q, col: lin('#cfc4a8'), loose: true, ao: false, cast: false }); h += t; } },
  scrolls: (k, r, x, y, z) => { for (let i = 0, n = 2 + r.i(3); i < n; i++) k.add(MATTE, new THREE.CylinderGeometry(0.035, 0.035, 0.36, 8).rotateZ(Math.PI / 2), { x: x + r.r(-0.15, 0.15), y: y + 0.035 + (i === 3 ? 0.06 : 0), z: z + (i % 3) * 0.08, ry: r.r(-0.4, 0.4), col: jit(r, '#a89878', 0.1), loose: true, ao: false }); },
  cushions: (k, r, x, y, z, P) => { for (let i = 0, n = 1 + r.i(2); i < n; i++) k.add(CLOTH, new THREE.SphereGeometry(0.3, 10, 6).scale(1, 0.32, 1), { x: x + i * 0.1, y: y + 0.09 + i * 0.16, z, ry: r() * 6, col: jit(r, r.pick(P.cloth || ['#7a3a30', '#3a5a6a', '#8a7040', '#5a6a4a'])), loose: true, ao: false }); },
  pot: (k, r, x, y, z, P) => { const s = r.r(0.8, 1.5); k.add(r() < 0.5 ? GLOSS : MATTE, turned([[0, 0], [0.1, 0], [0.17, 0.12], [0.18, 0.24], [0.11, 0.36], [0.09, 0.42], [0.12, 0.45], [0.08, 0.45], [0.07, 0.38], [0, 0.38]].map(([a, b]) => [a * s, b * s]), 12), { x, y, z, col: jit(r, r.pick(P.pots || ['#9a5a3a', '#6a7a80', '#b0a080', '#4a5a50'])), loose: true, ao: false }); },
  candles: (k, r, x, y, z) => { for (let i = 0, n = 3 + r.i(3); i < n; i++) { const h = r.r(0.08, 0.3), a = i * 2.4, d = i ? 0.1 : 0, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; k.add(SATIN, new THREE.CylinderGeometry(0.03, 0.035, h, 7), { x: px, y: y + h / 2, z: pz, col: lin('#d8ccb0'), loose: true, ao: false, cast: false }); k.add('glow:#ffb050:3', new THREE.SphereGeometry(0.014, 5, 4).scale(1, 1.8, 1), { x: px, y: y + h + 0.03, z: pz }); } },
  sacks: (k, r, x, y, z) => { for (let i = 0, n = 1 + r.i(3); i < n; i++) k.add(CLOTH, new THREE.SphereGeometry(0.3, 9, 6).scale(1.2, 0.6, 0.85), { x: x + (i % 2) * 0.5, y: y + 0.16 + (i > 1 ? 0.28 : 0), z: z + r.r(-0.1, 0.1), ry: r() * 6, col: jit(r, '#8a7656'), loose: true, ao: false }); },
  crate: (k, r, x, y, z, P) => { const s = r.r(0.35, 0.6), a = r() * 6, c = jit(r, P.wood || '#8a6a48'); k.box(MATTE, x, y, z, s, s, s, { ry: a, col: c, loose: true, ao: false }); for (const h of [0.08, 0.92]) k.add(MATTE, chip(s * 1.04, s * 0.12, s * 1.04), { x, y: y + s * h, z, ry: a, col: c.map(v => v * 0.7), loose: true, ao: false, cast: false }); },
  logs: (k, r, x, y, z) => { const a = r() * 6; for (let i = 0; i < 5; i++) { const row = i < 3 ? 0 : 1, o = row ? (i - 3.5) * 0.17 : (i - 1) * 0.17; k.add(MATTE, new THREE.CylinderGeometry(0.08, 0.085, 0.6, 7).rotateX(Math.PI / 2), { x: x + Math.cos(a) * o, y: y + 0.08 + row * 0.14, z: z - Math.sin(a) * o, ry: a, col: jit(r, '#5e4632'), loose: true, ao: false }); } },
  cases: (k, r, x, y, z, P) => { const w = r.r(0.4, 0.8), h = w * 0.55, a = r() * 6, c = jit(r, r.pick(P.cases || ['#8a9098', '#4a5058', '#b0a890']), 0.1); k.box(SATIN, x, y, z, w, h, w * 0.65, { ry: a, col: c, loose: true, ao: false }); k.add(MATTE, chip(w * 1.02, 0.025, w * 0.665), { x, y: y + h * 0.7, z, ry: a, col: lin('#202428'), loose: true, ao: false, cast: false }); k.add('glow:#60c0ff:1.5', chip(w * 0.2, 0.02, w * 0.67), { x, y: y + h * 0.4, z, ry: a }); },
  cable: (k, r, x, y, z) => { const pts = []; let a = r() * 6, px = x, pz = z; for (let i = 0; i < 6; i++) { pts.push(new THREE.Vector3(px, y + 0.02, pz)); a += r.r(-0.9, 0.9); px += Math.cos(a) * 0.4; pz += Math.sin(a) * 0.4; } k.add(SATIN, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.018, 5), { col: lin('#1c1e22'), loose: true, ao: false, cast: false }); },
  embers: (k, r, x, y, z) => { for (let i = 0; i < 6; i++) { const s = r.r(0.03, 0.08), px = x + r.r(-0.5, 0.5), pz = z + r.r(-0.5, 0.5); k.add(i % 3 ? MATTE : 'glow:#ff5010:2.5', pebble(r, s), { x: px, y: y + s * 0.2, z: pz, col: lin('#1a1614'), loose: true, ao: false, cast: false }); } },
  char: (k, r, x, y, z) => { ITEMS.planks(k, r, x, y, z, { wood: '#2a2420' }); ITEMS.rubble(k, r, x, y, z, { stone: '#3a3634' }); },
  coins: (k, r, x, y, z) => { for (let i = 0; i < 7; i++) k.add(METAL, new THREE.CylinderGeometry(0.025, 0.025, 0.006, 8), { x: x + r.r(-0.2, 0.2), y: y + 0.004 + (i % 2) * 0.006, z: z + r.r(-0.2, 0.2), col: lin('#c9a04e'), loose: true, ao: false, cast: false }); },
  cups: (k, r, x, y, z) => { for (let i = 0, n = 1 + r.i(3); i < n; i++) k.add(GLOSS, turned([[0, 0], [0.03, 0], [0.04, 0.1], [0.035, 0.1], [0.028, 0.01], [0, 0.01]], 8), { x: x + r.r(-0.2, 0.2), y, z: z + r.r(-0.2, 0.2), col: jit(r, r.pick(['#c0c8d0', '#a04060', '#d0c0a0'])), loose: true, ao: false, cast: false }); },
};
const TALL = new Set(['stones', 'bottles', 'pot', 'cushions', 'sacks', 'crate', 'logs', 'cases', 'candles', 'books']);

Object.assign(ITEMS, {
  bolts: (k, r, x, y, z) => { for (let i = 0, n = 3 + r.i(5); i < n; i++) k.add(METAL, new THREE.CylinderGeometry(0.012, 0.012, 0.05, 6).rotateZ(Math.PI / 2), { x: x + r.r(-0.25, 0.25), y: y + 0.012, z: z + r.r(-0.25, 0.25), ry: r() * 6, col: jit(r, '#9a9ea4'), loose: true, ao: false, cast: false }); },
  pouches: (k, r, x, y, z, P) => { for (let i = 0, n = 1 + r.i(3); i < n; i++) k.add(CLOTH, new THREE.SphereGeometry(0.2, 10, 6).scale(1.3, 0.55, 0.9), { x: x + (i % 2) * 0.4, y: y + 0.1 + (i > 1 ? 0.18 : 0), z: z + r.r(-0.1, 0.1), ry: r() * 6, col: jit(r, r.pick(P.cloth || ['#d8d8d4', '#c8ccd0', '#b8bcc4']), 0.08), loose: true, ao: false }); },
  tools: (k, r, x, y, z) => { const a = r() * 6; k.add(METAL, chip(0.24, 0.012, 0.03), { x, y: y + 0.008, z, ry: a, col: lin('#a0a4aa'), loose: true, ao: false, cast: false }); k.add(SATIN, new THREE.CylinderGeometry(0.016, 0.016, 0.1, 8).rotateZ(Math.PI / 2), { x: x + 0.15, y: y + 0.016, z: z + 0.12, ry: a + 1, col: jit(r, r.pick(['#c03020', '#d0a020', '#2050a0'])), loose: true, ao: false, cast: false }); k.add(METAL, new THREE.CylinderGeometry(0.004, 0.004, 0.12, 5).rotateZ(Math.PI / 2), { x: x + 0.15 + Math.cos(a + 1) * 0.11, y: y + 0.016, z: z + 0.12 - Math.sin(a + 1) * 0.11, ry: a + 1, col: lin('#b0b0b0'), loose: true, ao: false, cast: false }); },
  shards: (k, r, x, y, z) => { for (let i = 0, n = 4 + r.i(6); i < n; i++) { const s = r.r(0.03, 0.12); k.add(GLOSS, pebble(r, s, 0.25), { x: x + r.r(-0.5, 0.5), y: y + 0.01, z: z + r.r(-0.5, 0.5), ry: r() * 6, col: jit(r, r.pick(['#a8c0c8', '#d0d0cc', '#404448'])), loose: true, ao: false, cast: false }); } },
  boxes: (k, r, x, y, z) => { const s = r.r(0.3, 0.5), a = r() * 6; k.box(MATTE, x, y, z, s, s * 0.75, s * 0.8, { ry: a, col: jit(r, '#a8845a', 0.12), loose: true, ao: false }); k.add(SATIN, chip(s * 1.01, 0.004, 0.06), { x, y: y + s * 0.75, z, ry: a, col: lin('#c8b088'), loose: true, ao: false, cast: false }); },
  gems: (k, r, x, y, z) => { for (let i = 0, n = 3 + r.i(5); i < n; i++) { const s = r.r(0.03, 0.1); k.add(GLOSS, pebble(r, s, 0.7), { x: x + r.r(-0.4, 0.4), y: y + s * 0.2, z: z + r.r(-0.4, 0.4), ry: r() * 6, col: jit(r, r.pick(['#4a6a60', '#7a4a50', '#9a7a40', '#4a5a70', '#6a5a70'])), loose: true, ao: false, cast: false }); } },
});
for (const t of ['pouches', 'boxes']) TALL.add(t);

// ------------------------------------------------------------------ the character of each place
// age, moss, dust; floor and wall decals; clutter; models to scatter [name, scale]
const THEMES = {
  ship: { age: 0.18, floor: ['scuff', 'stain', 'scuff'], wall: ['streak'], items: ['pouches', 'cable', 'cases'], few: 0.35, faint: 0.4, cases: ['#c8ccd0', '#8a9098', '#b8a070'] },
  wreck: { age: 0.6, dust: 0.3, floor: ['scorch', 'stain', 'scuff', 'star'], wall: ['streak', 'crack'], items: ['shards', 'shards', 'cable', 'bolts', 'tools', 'pouches'], few: 0.8 },
  tunnel: { age: 0.45, dust: 0.2, floor: ['scuff', 'stain', 'dust'], wall: ['streak'], items: ['bolts', 'tools', 'shards'], few: 0.4, faint: 0.5 },
  home: { age: 0.25, floor: ['scuff', 'stain'], wall: ['crack'], items: ['books', 'cushions', 'paper', 'cups'], few: 0.4, faint: 0.45 },
  office: { age: 0.2, floor: ['scuff', 'stain'], wall: ['streak'], items: ['paper', 'books', 'boxes'], few: 0.35, faint: 0.4 },
  school: { age: 0.3, floor: ['scuff', 'scuff', 'stain'], wall: ['bill'], items: ['paper', 'books', 'paper'], few: 0.5, faint: 0.5 },
  bar: { age: 0.5, floor: ['stain', 'scuff', 'puddle'], wall: ['streak', 'bill'], items: ['bottles', 'cups', 'boxes'], few: 0.5, faint: 0.6 },
  lab: { age: 0.2, floor: ['scuff', 'stain', 'drain'], wall: ['streak'], items: ['cable', 'boxes', 'paper', 'cases'], few: 0.4, faint: 0.4 },
  clean: { age: 0.1, floor: ['scuff'], wall: [], items: ['cable'], few: 0.25, faint: 0.3 },
  navy: { age: 0.4, floor: ['scuff', 'stain', 'paint'], wall: ['streak', 'rust'], items: ['cable', 'cases', 'bolts'], few: 0.4, faint: 0.55, cases: ['#5a6470', '#7a8088'] },
  works: { age: 0.65, dust: 0.3, floor: ['stain', 'scorch', 'crack', 'paint', 'drain', 'scuff'], wall: ['streak', 'rust', 'crack'], items: ['cable', 'tools', 'bolts', 'cases', 'crate', 'boxes'], cases: ['#8a3020', '#5a6068', '#a08030'] },
  cell: { age: 0.7, dust: 0.3, floor: ['crack', 'stain', 'drain', 'dust'], wall: ['streak', 'crack', 'breach'], items: ['paper', 'cups', 'rubble'], few: 0.5 },
  deck: { age: 0.6, floor: ['stain', 'scorch', 'scuff', 'paint', 'dust'], wall: ['rust', 'streak'], items: ['cable', 'cases', 'bolts'], cases: ['#c0a020', '#6a7078'] },
  desert: { age: 0.7, dust: 0.8, floor: ['steps', 'steps', 'dust'], wall: ['crack', 'streak'], items: ['pebbles', 'pebbles', 'stones'], stone: '#a88a68' },
  steppe: { age: 0.8, dust: 0.6, floor: ['crack', 'stain', 'dust', 'steps'], wall: ['streak', 'rust', 'crack'], items: ['pebbles', 'rubble', 'cases', 'cable'], stone: '#8a7a64' },
  snow: { age: 0.4, floor: ['steps', 'steps'], wall: ['streak'], items: ['cable', 'cases'], cases: ['#c05020', '#6a7078'], few: 0.5 },
  erid: { age: 0.5, dust: 0.3, floor: ['dust', 'stain'], wall: ['streak'], items: ['pebbles', 'gems', 'gems', 'stones'], models: [['pebble', 1.6], ['pebble2', 2.2]], stone: '#8a7464' },
  hall: { age: 0.35, dust: 0.2, floor: ['dust', 'scuff'], wall: ['streak'], items: ['pebbles', 'stones'], few: 0.4, faint: 0.5, stone: '#8a7464' },
  burnt: { age: 1, dust: 0.5, floor: ['scorch', 'scorch', 'crack', 'star', 'dust'], wall: ['streak', 'streak', 'crack', 'breach'], items: ['char', 'rubble', 'shards', 'embers'] },
  none: { age: 0.3, floor: [], wall: [], items: [] },
};

/**
 * Survey, dress and describe a set before it is built.
 * o: { name, theme, at:[x,z], r, yaw, clear (radius kept free), open, wet, snow, burnt, fire, amount, y, ground, groundKey, vista, keep:[[x,z,r]] }
 * Returns the description Stage.setPlace wants.
 */
export function dress(k, o) {
  let T = THEMES[o.theme] || THEMES.office;
  if (o.burnt) T = THEMES.burnt; else if (o.snow) T = THEMES.snow;
  const [cx, cz] = o.at || [0, 0], u = k.unit || 1, R = Math.min(o.r || 12, 22 * u), amount = o.amount ?? 1;
  const place = { y: o.y ?? 0, unit: u, age: clamp((o.age ?? T.age) * (o.fire ? 1.3 : 1), 0, 1), moss: o.fire || o.burnt ? 0 : T.moss || 0, dust: T.dust || 0, wet: o.wet ? 0.8 : 0, snow: o.snow ? 0.85 : 0, soot: o.burnt ? 0.6 : o.fire ? 0.45 : 0 };
  if (T === THEMES.none) return place;
  const S = k.survey = new Survey(k, cx, cz, R * 2.4, { y: o.y, ground: o.ground, groundKey: o.groundKey, n: amount < 0.6 ? 96 : 128 });
  const main = S.main(); if (main) place.ground = meanCol(main);
  place.y = S.floor(cx, cz) ?? S.ref;
  const occ = S.occlusion(); if (occ) { place.occ = occ; k.own.push(() => { if (atmos.tOcc.value === occ.tex) { atmos.tOcc.value = BLANK.occ; atmos.uOcc.value.w = 0; } occ.tex.dispose(); }); }
  if (amount <= 0) return place;

  const r = rng(hash(o.name || o.theme || 'set') + 17), yaw = o.yaw ?? 0, co = Math.cos(yaw), si = Math.sin(yaw);
  const free = o.clear ?? 2.6 * u;
  // right and back offsets as the usual camera sees them
  const rel = (x, z) => [(x - cx) * co - (z - cz) * si, -((x - cx) * si + (z - cz) * co)];
  const world = (a, b) => [cx + a * co - b * si, cz - a * si - b * co];
  const kept = (x, z, pad) => (o.keep || []).some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr + pad);
  const spot = (inner = o.ring?.[0]) => (o.ring ? (() => { const a = r() * TAU, d = Math.sqrt(r.r(inner * inner, o.ring[1] ** 2)); return [cx + Math.cos(a) * d, cz + Math.sin(a) * d]; })() : world(r.r(-R, R) * 0.9, r.r(-0.35, 1) * R));
  const onLand = (x, z) => k.land && !o.ground && Math.abs((S.floor(x, z) ?? 0) - k.land(x, z)) < 0.01;
  const heightAt = (x, z) => (onLand(x, z) ? k.land(x, z) : S.floor(x, z) ?? place.y);

  // ---- decals on the floor
  const D = new Decals(), faint = T.faint || 1;
  let kinds = T.floor.slice(); if (o.wet) kinds = kinds.concat(['puddle']); if (o.fire) kinds = kinds.concat(['scorch', 'scorch']);
  const laid = [];
  const nFloor = kinds.length ? Math.round(12 * amount * (T.few || 1) * (o.ring ? 1.4 : 1)) : 0;
  for (let i = 0, tries = 0; i < nFloor && tries < nFloor * 8; tries++) {
    const [x, z] = spot(o.decalFrom ?? o.ring?.[0]); let kind = r.pick(kinds);
    const key = S.key(x, z); if (!key) continue;
    const stuff = stuffOf(key), soft = stuff === 'ground';
    if (soft && ['crack', 'star', 'drain', 'paint', 'scuff'].includes(kind) && !/desert|regolith/.test(key)) kind = r.pick(['stain', 'leaves', 'moss'].filter(q => kinds.includes(q)).concat(o.wet ? ['puddle'] : ['stain']));
    if (soft && ['drain', 'paint', 'scuff', 'star'].includes(kind)) continue;
    if (!soft && kind === 'steps') kind = 'stain';
    if (stuff === 'wood' && ['crack', 'star', 'moss', 'drain'].includes(kind)) kind = r.pick(['scuff', 'stain']);
    if (key.startsWith('pic')) continue;
    const size = ({ drain: 0.9, paint: 1.4, steps: 1.6, crack: 2, star: 1.8, leaves: 2.2, puddle: 2.2 }[kind] || 2) * r.r(0.7, 1.3) * u;
    if (laid.some(([a, b, s]) => Math.hypot(a - x, b - z) < (s + size) * 0.4)) continue;
    const land = onLand(x, z);
    if (!S.clear(x, z, size * 0.4, { tol: land ? 0.5 : 0.03 })) continue;
    if (o.ring ? kept(x, z, size * 0.4) : Math.hypot(x - cx, z - cz) < free * 0.7 && kind !== 'stain' && kind !== 'scuff') continue;
    laid.push([x, z, size]); i++;
    const a = ({ stain: 0.45, dust: 0.5, steps: 0.6, scuff: 0.6, paint: 0.55, puddle: 0.6, scorch: 0.55, moss: 0.7, leaves: 0.85 }[kind] || 0.8) * faint * (o.decalK || 1);
    D.ground(kind, x, S.floor(x, z), z, size, r() * TAU, { a, h: land ? k.land : null, lift: (land ? 0.03 : 0.012) * u, long: kind === 'steps' ? 1.6 : 1 });
  }
  // soot under every fire
  for (const f of k.fires) { const y = S.floor(f.x, f.z); if (y !== null && f.y - y < 0.6 * u && S.clear(f.x, f.z, 0.3)) D.ground('scorch', f.x, y, f.z, 1.6 * f.s + 0.6, r() * TAU, { a: 0.8 }); }

  // ---- decals on walls
  if (T.wall.length) {
    const faces = wallFaces(k, cx, cz, R * 1.3, place.y);
    const nWall = Math.round(10 * amount * (T.few || 1));
    for (let i = 0, tries = 0; faces.length && i < nWall && tries < nWall * 10; tries++) {
      const F = r.pick(faces), stuff = stuffOf(F.key); let kind = r.pick(T.wall);
      if (stuff === 'cloth' || stuff === 'polish' || (F.key.startsWith('#') && !/hull|satin|metal|xeno/.test(F.key))) continue;
      if (kind === 'breach' && !(stuff === 'plaster' || /concrete/.test(F.key))) kind = 'crack';
      if (kind === 'rust' && stuff !== 'metal') kind = 'streak';
      if (stuff === 'wood' || stuff === 'metal') { if (['crack', 'moss', 'breach'].includes(kind)) kind = stuff === 'metal' ? 'rust' : 'streak'; }
      const top = Math.min(F.y1, place.y + 5 * u), bot = Math.max(F.y0, place.y);
      if (top - bot < 1.5 * u) continue;
      const w = r.r(1, 2) * u, h = kind === 'streak' || kind === 'rust' ? Math.min(top - bot, r.r(1.8, 3.2) * u) : kind === 'bill' ? w * 0.8 : w;
      const ww = kind === 'bill' ? w * 0.7 : w;
      const s = clamp(F.along + r.r(-R, R) * 0.7, -F.W / 2 + ww / 2, F.W / 2 - ww / 2); if (F.W < ww) continue;
      const y = kind === 'streak' || kind === 'rust' ? top - h / 2 - 0.05 : kind === 'moss' ? bot + h / 2 : kind === 'bill' ? bot + 1.6 * u : r.r(bot + h / 2, Math.max(bot + h / 2, top - h / 2));
      const x = F.p.x + F.t.x * s, z = F.p.z + F.t.z * s;
      // solid wall behind every corner and nothing standing in front
      let ok = true;
      for (const [a, b] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [-1, 0], [1, 0]]) {
        const px = x + F.t.x * a * ww * 0.45, py = y + b * h * 0.45, pz = z + F.t.z * a * ww * 0.45;
        if (!Solids.has(F.s, px - F.n.x * 0.05, py, pz - F.n.z * 0.05) || k.solids.hit(px + F.n.x * 0.06, py, pz + F.n.z * 0.06, F.s)) { ok = false; break; }
      }
      if (!ok || (k.hung || []).some(q => Math.abs((q.x - x) * F.n.x + (q.z - z) * F.n.z) < 0.5 && Math.abs((q.x - x) * F.t.x + (q.z - z) * F.t.z) < q.w / 2 + ww / 2 && Math.abs(q.y - y) < q.h / 2 + h / 2)) continue;
      if (laid.some(([a, b, c, d]) => d !== undefined && Math.hypot(a - x, b - z, d - y) < (c + ww) * 0.5)) continue;
      laid.push([x, z, ww, y]); i++;
      D.wall(kind, x, y, z, F.n.x, F.n.z, ww, h, { a: ({ streak: 0.7, bill: 0.95 }[kind] || 0.85) * faint });
    }
  }
  D.build(k); place.decals = D.n;

  // ---- clutter
  let items = (o.items || T.items).slice(); if (o.fire) items = items.concat(['embers', 'char']);
  const nItems = items.length ? Math.round(22 * amount * (T.few || 1) * (o.itemK || 1)) : 0;
  let made = 0;
  const taken = [];
  for (let tries = 0; tries < nItems * 12 && made < nItems; tries++) {
    const [x, z] = spot(), kind = r.pick(items), tall = TALL.has(kind), [a, b] = rel(x, z), d = Math.hypot(x - cx, z - cz);
    if (d < (o.ring ? free : tall ? free + 1.2 * u : free * 0.8)) continue;
    if (!o.ring) {
      if (tall && b < 0.5) continue; // nothing bulky between camera and cast
            if (tall && d > R) continue;
    }
    if (kept(x, z, 0.5) || taken.some(([p, q]) => Math.hypot(p - x, q - z) < 0.9 * u)) continue;
    const land = onLand(x, z);
    if (!S.clear(x, z, tall ? 0.45 : 0.35, { tol: land ? 0.25 : 0.04, rugs: !tall && kind === 'petals' })) continue;
    // indoors, belongings gather against walls and furniture
    if (!o.open && !o.ring && S.crowd(x, z, 1.6) > 1.3 && r() < 0.85) continue;
    if (tall && !S.clear(x, z, 0.8, { tol: land ? 0.4 : 0.04 })) continue;
    const key = S.key(x, z) || '';
    if (['pebbles', 'stones', 'twigs', 'shells'].includes(kind) && ['wood', 'polish', 'cloth'].includes(stuffOf(key))) continue;
    const y = heightAt(x, z) + (S.cover[S.at(x, z)] ? 0.02 : 0);
    if (u !== 1) k.at(x, y, z, 0, () => ITEMS[kind](k, r, 0, 0, 0, T), u); else ITEMS[kind](k, r, x, y, z, T);
    taken.push([x, z]); made++;
  }
  if (T.models && !o.burnt) for (let i = 0, n = Math.round(40 * amount); i < n; i++) {
    const [x, z] = spot(); if (Math.hypot(x - cx, z - cz) < free || kept(x, z, 0.3)) continue;
    if (stuffOf(S.key(x, z) || '') !== 'ground' || !S.clear(x, z, 0.3, { tol: 0.4 })) continue;
    const [m, s] = r.pick(T.models); if (has(m)) k.many(m, x, heightAt(x, z) - 0.03, z, r() * TAU, s * r.r(0.7, 1.3), { shadow: false });
  }
  place.clutter = made;
  return place;
}
