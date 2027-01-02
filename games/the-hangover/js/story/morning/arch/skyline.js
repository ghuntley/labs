// The city seen from `medium` up: towers with real massing, photographed facades, floodlighting,
// a carpet of lights that opens into bokeh, and a photographed horizon.
// Textures come from tests/the-hangover/morning/art2/city_tex.py. city.js hands over to this file.
import * as THREE from '../../../../vendor/three.js';
import { random } from '../../../core/math.js';
import { CITY } from './cells-city.js';
import { tex } from './surf.js';
import { dataTex, fbm } from './mats.js';

const PI = Math.PI, TAU = PI * 2, DIR = 'morning/city/';
const STY = Object.fromEntries(CITY.styles.map((s, i) => [s.n, { ...s, i }]));
const _c = new THREE.Color(), _v = new THREE.Vector3();
const col = (c, k = 1) => { _c.set(c); return [_c.r * k, _c.g * k, _c.b * k]; };
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const WHITE = [1, 1, 1], BLACK = [0, 0, 0];

export const richCity = k => k.d >= 2 && !!k.R.texture && k.real;
const sizes = k => (k.d >= 3 ? [3072, 1536, 1536] : [1536, 1024, 1024]);
export function preloadCity(k, night = k.night) {
  if (!richCity(k)) return Promise.resolve();
  const [a, b, c] = sizes(k), lit = night || k.dusk;
  return Promise.all([tex(k, DIR + 'fac_c', { repeat: false, max: a }), tex(k, DIR + 'fac_m', { repeat: false, srgb: false, max: c }), lit && tex(k, DIR + 'fac_e', { repeat: false, max: b }),
    tex(k, DIR + 'ground', { max: 1024 }), lit && tex(k, DIR + 'ground_e', { max: 1024 }), tex(k, DIR + (night ? 'far_night' : 'far_day')), !night && tex(k, DIR + 'range')]);
}

let HOLD;
const hold = () => (HOLD ||= (() => { const t = new THREE.DataTexture(new Uint8Array([90, 88, 84, 255, 0, 128, 128, 255, 0, 0, 0, 255]), 1, 3); t.needsUpdate = true; return t; })());
const macro = () => dataTex('citymacro', 128, (u, v) => [fbm(u, v, 4, 4), fbm(u, v, 8, 3, 8, 5), fbm(u, v, 16, 2, 2, 9), 1]);

// ---------------------------------------------------------------- material
function facadeMat(k, mode) {
  const key = 'cityfac' + mode; if (k._cityMats?.[key]) return k._cityMats[key];
  const night = mode === 'n', lit = mode !== 'l', [a, b, c] = sizes(k);
  const U = { cM: { value: hold() }, cE: { value: hold() }, cN: { value: macro() }, cK: { value: new THREE.Vector4((night ? 3.0 : 1.5) * (k.cityGlow ?? 1), (night ? 0.8 : 0.45) * (k.cityGlow ?? 1), night ? 0.2 : 1, 0) },
    cS: { value: CITY.styles.map(s => new THREE.Vector2(s.glass, s.mode)) } };
  const m = new THREE.MeshStandardMaterial({ map: hold(), roughness: 0.8, metalness: 0 });
  m.name = key; m.userData.avg = new THREE.Color(0.4, 0.38, 0.35); m.userData.u = U;
  const job = Promise.all([tex(k, DIR + 'fac_c', { repeat: false, max: a }), tex(k, DIR + 'fac_m', { repeat: false, srgb: false, max: c }), lit ? tex(k, DIR + 'fac_e', { repeat: false, max: b }) : null])
    .then(([A, M, E]) => { if (A) m.map = A; if (M) U.cM.value = M; if (E) U.cE.value = E; });
  k.R.track?.(job);
  const C = CITY.cols.toFixed(1), R = CITY.rows.toFixed(1), P = CITY.pad.toFixed(5), I = (1 - 2 * CITY.pad).toFixed(5);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aF; attribute vec3 aT; attribute vec3 aL; varying vec4 vF; varying vec3 vT; varying vec3 vL; varying vec2 vU; varying vec3 vW; varying vec3 vNw;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vF = aF; vT = aT; vL = aL; vU = uv; vW = (modelMatrix * vec4(position, 1.0)).xyz; vNw = normalize(mat3(modelMatrix) * normal);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D cM, cE, cN; uniform vec4 cK; uniform vec2 cS[${CITY.styles.length}];
varying vec4 vF; varying vec3 vT; varying vec3 vL; varying vec2 vU; varying vec3 vW; varying vec3 vNw;
float cHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`)
      .replace('#include <map_fragment>', `
float cId = floor(vF.x + 0.5); vec2 cSt = cS[int(cId)];
vec2 cCell = vec2(mod(cId, ${C}), ${R} - 1.0 - floor(cId / ${C}));
vec2 cSc = vec2(${I} / ${C}, ${I} / ${R});
vec2 cUv = (cCell + ${P} + fract(vU) * ${I}) / vec2(${C}, ${R});
vec2 cGx = clamp(dFdx(vU) * cSc, -0.02, 0.02), cGy = clamp(dFdy(vU) * cSc, -0.02, 0.02);
vec3 cA = textureGrad(map, cUv, cGx, cGy).rgb * vT;
vec3 cMk = textureGrad(cM, cUv, cGx, cGy).rgb;
vec2 cPl = vec2(vW.x + vW.z, vW.y + (abs(vNw.y) > 0.7 ? vW.z * 1.7 : 0.0));
vec3 cMac = texture2D(cN, cPl / 260.0 + vF.z).rgb;
float cGl = cMk.r * max(cSt.x, 0.25);
${night ? '' : `cA *= mix(0.86, 1.1, cMac.r) * mix(0.94, 1.04, texture2D(cN, cPl / vec2(40.0, 160.0)).b);
// sky lying in the glass
{ vec3 V = normalize(vW - cameraPosition); vec3 Rf = reflect(V, normalize(vNw));
  float pane = cHash(floor(vU * vec2(12.0, 12.0)) + vF.z * 17.0);
  float ry = Rf.y + (pane - 0.5) * 0.08 + (cMac.g - 0.5) * 0.5;
  vec3 sky = mix(vec3(0.75, 0.82, 0.9), vec3(0.25, 0.42, 0.75), smoothstep(0.0, 0.45, ry));
  sky = mix(vec3(0.16, 0.15, 0.14) * (0.6 + cMac.b), sky, smoothstep(-0.12, 0.06, ry + (cMac.r - 0.5) * 0.5));
  float fr = 0.35 + 0.6 * pow(1.0 - abs(dot(V, normalize(vNw))), 3.0);
  cA = mix(cA, cA * (0.35 + sky * fr * 2.2), cMk.r * cSt.x * 0.8); }
cA = pow(cA, vec3(1.15)) * 0.95;`}
diffuseColor.rgb *= cA * vF.w * cK.z;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(0.85, ${night ? '0.5' : '0.28'}, cGl);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = ${night ? '0.0' : '0.35'} * cMk.r * cSt.x;`)
      .replace('#include <emissivemap_fragment>', lit ? `
{ vec3 E = textureGrad(cE, cUv, cGx, cGy).rgb;
  if (cSt.y > 2.5) totalEmissiveRadiance += E * vL * cK.y;
  else {
    float on = 1.0;
    if (cSt.y < 0.5) {
      float th = fract(cMk.b + cHash(floor(vU) + vF.z * 31.0));
      float far = smoothstep(0.004, 0.02, max(length(dFdx(vU)), length(dFdy(vU))));
      on = mix(step(th, vF.y), vF.y, far);
    } else on = vF.y * 1.6;
    totalEmissiveRadiance += E * on * cK.x;
    float catchL = (0.15 + 1.5 * cMk.g * cMk.g) * (1.0 - cMk.r * 0.85);
    // fans of light from fittings spaced along the wall
    float fan = cSt.y < 1.5 ? 0.55 + 0.75 * pow(0.5 + 0.5 * cos(cPl.x * 0.52 + vF.z * 6.0), 2.0) : 1.0;
    vec3 alb = mix(vec3(dot(cA, vec3(0.333))), cA, 0.5);
    totalEmissiveRadiance += (alb * 0.9 + 0.03) * vL * catchL * fan * cK.y * vF.w;
  } }` : '');
  };
  m.customProgramCacheKey = () => 'obcity' + mode;
  k.owned.push(m); (k._cityMats ||= {})[key] = m; return m;
}

// ---------------------------------------------------------------- geometry
class Buf {
  constructor() { this.p = []; this.n = []; this.uv = []; this.f = []; this.t = []; this.l = []; this.i = []; }
  get count() { return this.p.length / 3; }
  geometry() {
    const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    A('position', this.p, 3); A('normal', this.n, 3); A('uv', this.uv, 2); A('aF', this.f, 4); A('aT', this.t, 3); A('aL', this.l, 3);
    g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

// A surface description: { s: style, t: tint, l: flood | (y, u) => flood, occ, seed, ao: number | y => number, fit, uo, vo }
export class City {
  constructor(k, night) {
    this.k = k; this.night = night; this.lit = night || k.dusk; this.mode = night ? 'n' : k.dusk ? 'd' : 'l';
    this.bufs = new Map(); this.M = new THREE.Matrix4(); this.stack = []; this.r = random(977); this.dots = []; this.b = null; this.n = 0;
  }
  begin(x, y, z, ry, far) {
    const k = this.k; this.M.copy(k.M);
    _v.set(x, y, z).applyMatrix4(this.M);
    const layer = k.layer || (far ? 'far' : ''), ch = k.chunk ? Math.floor(_v.z / k.chunk) : null, key = layer + '|' + ch;
    let b = this.bufs.get(key); if (!b) { b = new Buf(); b.layer = layer; b.ch = ch; this.bufs.set(key, b); }
    this.b = b; this.layer = layer; this.stack.length = 0; this.push(x, y, z, ry);
    return this;
  }
  push(x, y, z, ry = 0) { this.stack.push(this.M.clone()); this.M.multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)); return this; }
  pop() { this.M = this.stack.pop(); return this; }
  at(x, y, z, ry, fn) { this.push(x, y, z, ry); fn(); this.pop(); }
  world(x, y, z) { return _v.set(x, y, z).applyMatrix4(this.M).toArray(); }

  vert(S, x, y, z, nx, ny, nz, u, v, wy) {
    const b = this.b, e = this.M.elements;
    b.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    b.n.push(e[0] * nx + e[4] * ny + e[8] * nz, e[1] * nx + e[5] * ny + e[9] * nz, e[2] * nx + e[6] * ny + e[10] * nz);
    b.uv.push(u, v);
    const ao = typeof S.ao === 'function' ? S.ao(wy) : S.ao ?? 1;
    b.f.push(S.s.i, S.occ ?? 0.4, S.seed || 0, ao);
    const t = S.t || WHITE; b.t.push(t[0], t[1], t[2]);
    const l = !this.lit || !S.l ? BLACK : typeof S.l === 'function' ? S.l(wy, u) : S.l; b.l.push(l[0], l[1], l[2]);
    return b.count - 1;
  }
  // One wall from a to b in plan, facing outward for a plan of negative area.
  face(S, ax, az, bx, bz, y0, y1, u0 = 0, o = {}) {
    const L = Math.hypot(bx - ax, bz - az); if (L < 0.01 || y1 - y0 < 0.01) return 0;
    const st = S.s, sc = S.sc || 1;
    let du = L / (st.w * sc), dv = (y1 - y0) / (st.h * sc);
    if (S.fit) { du = Math.max(1, Math.round(du)); dv = Math.max(1, Math.round(dv)); }
    else if (S.fitU) du = Math.max(1, Math.round(du * 4)) / 4;
    const v0 = S.fit ? 0 : (S.vo ?? y0 / (st.h * sc)), ua = u0 + (S.uo || 0);
    const nx = -(bz - az) / L, nz = (bx - ax) / L;
    const rows = o.rows || (typeof S.l === 'function' && this.lit || typeof S.ao === 'function' ? Math.min(6, Math.max(1, Math.ceil((y1 - y0) / 18))) : 1);
    const base = this.b.count, na = o.na || [nx, nz], nb = o.nb || [nx, nz];
    for (let j = 0; j <= rows; j++) {
      const f = j / rows, y = y0 + (y1 - y0) * f, v = v0 + dv * f;
      this.vert(S, ax, y, az, na[0], 0, na[1], ua, v, y); this.vert(S, bx, y, bz, nb[0], 0, nb[1], ua + du, v, y);
      if (j) { const q = base + (j - 1) * 2; this.b.i.push(q, q + 1, q + 3, q, q + 3, q + 2); }
    }
    return du;
  }
  // Walls around a plan, with a roof.
  prism(S, pts, y0, y1, o = {}) {
    let P = pts; if (area(P) > 0) P = P.slice().reverse();
    const n = P.length; let u = 0;
    const N = i => { const a = P[(i + n) % n], b = P[(i + 1 + n) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; };
    const sm = (a, b) => { if (a[0] * b[0] + a[1] * b[1] < 0.8) return null; const x = a[0] + b[0], z = a[1] + b[1], l = Math.hypot(x, z); return [x / l, z / l]; };
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], q = o.smooth ? { na: sm(N(i), N(i - 1)) || N(i), nb: sm(N(i), N(i + 1)) || N(i) } : {};
      u += this.face(o.side ? o.side(i, a, b) || S : S, a[0], a[1], b[0], b[1], y0, y1, u, q);
    }
    if (o.top !== false) this.cap(o.top || this.roofS, P, y1);
    if (o.under) this.cap(o.under, P, y0, true);
    return P;
  }
  cap(S, P, y, down = false) {
    const base = this.b.count, st = S.s;
    for (const [x, z] of P) this.vert(S, x, y, z, 0, down ? -1 : 1, 0, x / st.w, z / st.h, y);
    const tris = P.length <= 4 ? (P.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]]) : THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p[0], p[1])), []);
    for (const [a, b, c] of tris) {
      const cr = (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
      (cr > 0) !== down ? this.b.i.push(base + a, base + c, base + b) : this.b.i.push(base + a, base + b, base + c);
    }
  }
  box(S, w, h, d, x, y, z, o) { return this.prism(S, rect(w, d, x, z), y, y + h, o); }
  // A sloped band between two plans with the same number of points (mansards, spires, cornice slopes).
  loft(S, A, y0, B, y1, o = {}) {
    if (area(A) > 0) { A = A.slice().reverse(); B = B.slice().reverse(); }
    const n = A.length, st = S.s; let u = 0;
    for (let i = 0; i < n; i++) {
      const a = A[i], b = A[(i + 1) % n], c = B[(i + 1) % n], d = B[i];
      const ex = b[0] - a[0], ez = b[1] - a[1], fx = (c[0] + d[0] - a[0] - b[0]) / 2, fy = y1 - y0, fz = (c[1] + d[1] - a[1] - b[1]) / 2;
      let nx = -ez * fy, ny = ez * fx - ex * fz, nz = ex * fy; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const L = Math.hypot(ex, ez), L2 = Math.hypot(c[0] - d[0], c[1] - d[1]), du = L / st.w, du2 = L2 / st.w, sl = Math.hypot(fx, fy, fz) / st.h, m = u + du / 2;
      const q = this.vert(S, a[0], y0, a[1], nx, ny, nz, u, 0, y0);
      this.vert(S, b[0], y0, b[1], nx, ny, nz, u + du, 0, y0); this.vert(S, c[0], y1, c[1], nx, ny, nz, m + du2 / 2, sl, y1); this.vert(S, d[0], y1, d[1], nx, ny, nz, m - du2 / 2, sl, y1);
      this.b.i.push(q, q + 1, q + 2, q, q + 2, q + 3); u += du;
    }
    if (o.top) this.cap(o.top === true ? this.roofS : o.top, B, y1);
  }
  // Any flat quad or triangle given in order anticlockwise seen from outside.
  poly(S, P) {
    const [a, b, c] = P, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const base = this.b.count, st = S.s;
    for (const p of P) this.vert(S, p[0], p[1], p[2], nx, ny, nz, (p[0] + p[2]) / st.w, (Math.abs(ny) > 0.7 ? p[2] : p[1]) / st.h, p[1]);
    for (let i = 1; i < P.length - 1; i++) this.b.i.push(base, base + i, base + i + 1);
  }
  // A strut between two points.
  strut(S, a, b, r, r1 = r, seg = 4) {
    const A = new THREE.Vector3(...a), T = new THREE.Vector3(...b).sub(A), L = T.length(); T.normalize();
    const X = new THREE.Vector3(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0).cross(T).normalize(), Y = T.clone().cross(X);
    const base = this.b.count;
    for (let i = 0; i <= seg; i++) {
      const t = (i + 0.5) / seg * TAU, cx = Math.cos(t), cy = Math.sin(t), nx = X.x * cx + Y.x * cy, ny = X.y * cx + Y.y * cy, nz = X.z * cx + Y.z * cy;
      this.vert(S, a[0] + nx * r, a[1] + ny * r, a[2] + nz * r, nx, ny, nz, i / seg * 0.5, 0, a[1]);
      this.vert(S, b[0] + nx * r1, b[1] + ny * r1, b[2] + nz * r1, nx, ny, nz, i / seg * 0.5, L / S.s.h, b[1]);
      if (i) { const q = base + (i - 1) * 2; this.b.i.push(q, q + 2, q + 3, q, q + 3, q + 1); }
    }
  }
  lathe(S, prof, x, y, z, seg = 16, o = {}) {
    const base = this.b.count, R = Math.max(...prof.map(p => p[0])); let len = 0;
    const circ = o.fit ? Math.max(1, Math.round(TAU * R / S.s.w)) : TAU * R / S.s.w;
    for (let j = 0; j < prof.length; j++) {
      const [r, h] = prof[j], p0 = prof[Math.max(0, j - 1)], p1 = prof[Math.min(prof.length - 1, j + 1)];
      if (j) len += Math.hypot(r - prof[j - 1][0], h - prof[j - 1][1]);
      const dr = p1[0] - p0[0], dh = p1[1] - p0[1], l = Math.hypot(dr, dh) || 1;
      for (let i = 0; i <= seg; i++) {
        const t = i / seg * TAU, s = Math.sin(t), c = Math.cos(t);
        this.vert(S, x + s * r, y + h, z + c * r, s * dh / l, -dr / l, c * dh / l, i / seg * circ, len / S.s.h, y + h);
        if (i && j) { const q = base + (j - 1) * (seg + 1) + i - 1; this.b.i.push(q, q + 1, q + seg + 2, q, q + seg + 2, q + seg + 1); }
      }
    }
  }
  // A point of light.
  dot(x, y, z, c, size = 1, move) { if (this.lit) this.dots.push([...this.world(x, y, z), c[0], c[1], c[2], size, move ? move[0] : 0, move ? move[1] : 0, move ? move[2] : 0, this.layer]); }

  get roofS() { return (this._roof ||= { s: STY.roof, t: col('#a8a49c'), ao: 1 }); }

  flush() {
    const k = this.k;
    for (const b of this.bufs.values()) {
      if (!b.i.length) continue;
      const mesh = new THREE.Mesh(b.geometry(), facadeMat(k, this.mode)); mesh.name = 'city';
      const far = /^far/.test(b.layer);
      mesh.castShadow = !far && !this.night; mesh.receiveShadow = !far && !this.night; mesh.userData.hgIgnore = true; mesh.userData.bake = false;
      let parent = k.root;
      if (b.layer) { parent = k.layers[b.layer] ||= Object.assign(new THREE.Group(), { name: b.layer }); if (!parent.parent) k.root.add(parent); }
      if (b.ch !== null && k.reach) k.culled.push([mesh, (b.ch + 0.5) * k.chunkSize]);
      parent.add(mesh); k.owned.push(mesh.geometry);
    }
    this.bufs.clear();
    const groups = new Map();
    for (const d of this.dots) { const l = /^far/.test(d[11]) && d[11] !== 'far' ? d[11] : ''; if (!groups.has(l)) groups.set(l, []); groups.get(l).push(d); }
    for (const [l, list] of groups) {
      const pts = glitter(k, list, this.night ? 1 : 0.6);
      if (l) { const parent = k.layers[l] ||= Object.assign(new THREE.Group(), { name: l }); if (!parent.parent) k.root.add(parent); parent.add(pts); } else k.root.add(pts);
    }
    this.dots = [];
  }
}

const area = P => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const rect = (w, d, x = 0, z = 0) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]];
const chamfer = (w, d, c, x = 0, z = 0) => { const a = w / 2, b = d / 2; return [[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]].map(p => [p[0] + x, p[1] + z]); };
const ngon = (r, n, x = 0, z = 0, rz = r, a0 = 0) => Array.from({ length: n }, (_, i) => { const t = a0 + i / n * TAU; return [x + Math.cos(t) * r, z + Math.sin(t) * rz]; });
const grow = (P, g) => { // offset a convex-ish plan outward
  const n = P.length, s = area(P) < 0 ? -1 : 1;
  return P.map((p, i) => {
    const a = P[(i + n - 1) % n], b = P[(i + 1) % n];
    let ux = p[0] - a[0], uz = p[1] - a[1], vx = b[0] - p[0], vz = b[1] - p[1]; const l1 = Math.hypot(ux, uz) || 1, l2 = Math.hypot(vx, vz) || 1;
    ux /= l1; uz /= l1; vx /= l2; vz /= l2;
    const n1 = [uz * s, -ux * s], n2 = [vz * s, -vx * s], k = g / Math.max(0.4, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    return [p[0] + (n1[0] + n2[0]) * k, p[1] + (n1[1] + n2[1]) * k];
  });
};

export function city(k, night = k.night) {
  const key = night ? '_cityN' : '_cityD';
  if (!k[key]) { const c = (k[key] = new City(k, night)); (k.late ||= []).push(() => c.flush()); }
  return k[key];
}

// ---------------------------------------------------------------- towers
// Floodlight colours the way resort towers are actually washed: mostly warm and cool whites.
const WASH = { gold: '#ffc070', cream: '#ffd9a0', white: '#a8d0ff', blue: '#6aa8ff', bronze: '#ffa860', rose: '#ffb0a0', teal: '#70d8e0', dark: '#c0a0ff', sand: '#ffc888', silver: '#b8d4ff',
  precast: '#ffd0a0', palace: '#cfe4ff', ribbon: '#ffd8b0', stripe: '#90c0ff', office: '#ffc890', office2: '#c8dcff' };
const CLASSIC = new Set(['cream', 'sand', 'palace', 'precast']);
const GLASSY = new Set(['gold', 'blue', 'teal', 'bronze', 'dark']);

// Light thrown up a wall from its foot and down from its crown.
function wash(c, y0, y1, k = 1, o = {}) {
  const H = Math.max(1, y1 - y0), base = o.base ?? 0.1, up = o.up ?? 0.9, down = o.down ?? 0.8;
  return y => { const t = Math.min(1, Math.max(0, (y - y0) / H)); return mul(c, k * (base + up * (1 - t) ** 3 + down * t ** 5)); };
}

export function tower(k, x, z, w, d, h, kind = 'cream', o = {}) {
  const C = city(k, o.night ?? k.night), y = o.y || 0;
  C.begin(x, y, z, o.ry || 0, o.far);
  const [wx, , wz] = C.world(0, 0, 0), r = random(Math.abs(Math.round(wx * 7.3 + wz * 13.1 + h * 3)) + 11);
  const lod = o.lod ?? (o.far ? (Math.hypot(wx, wz) < 650 || o.hero ? 1 : 0) : 2);
  let style = o.style || kind;
  if (!o.style && lod === 0 && !GLASSY.has(kind) && r() < 0.5) style = r.pick(['office', 'office2', 'palace', 'ribbon', 'precast']);
  const st = STY[style] || STY.cream, glassy = GLASSY.has(style), classic = o.classic ?? (CLASSIC.has(style) || (style === 'rose' && r() < 0.5));
  const seed = r() * 10, occ = o.occ ?? (0.15 + r() * 0.35);
  const neon = col(o.neon || '#ffcc66');
  const wc = o.wash ? col(o.wash) : mixc(col(WASH[style] || '#ffd0a0'), neon, o.neon ? 0.25 : 0);
  const wk = (o.wk ?? (glassy ? 0.3 : 0.15 + r() ** 1.5 * 0.75)) * (lod === 0 ? 0.7 : 1);
  const trimC = col(o.trim || st.trim, 1.08), shape = o.shape || 'slab';
  const foot = yy => 0.72 + 0.28 * Math.min(1, yy / 40);
  const wall = (y0, y1, q = {}) => ({ s: st, seed, occ, sc: 0.85, uo: Math.floor(r() * 8) + Math.floor(r() * 4) / 4, vo: Math.floor(r() * 8), l: wash(wc, y0, y1, wk, q), ao: foot, t: o.tint ? col(o.tint) : WHITE, fitU: true });
  const trim = (l = 1, q = {}) => ({ s: STY.stone, t: trimC, seed, l: mul(wc, wk * l), ...q });
  const lamp = (c = neon, l = 2.2) => ({ s: STY.lamp, t: mixc(trimC, c, 0.3), l: mul(c, l), seed });
  const dark = { s: STY.louver, t: col('#8a8884'), seed, l: mul(wc, 0.05) };
  const roof = { s: STY.roof, t: col(r.pick(['#b0aca4', '#9a968e', '#c0bab0', '#8e8c88'])), seed };
  C._roof = roof;
  const keep = !o.far; // callers hang signs on the front of near towers

  const cornice = (P, yy, s = 1, l = 1.3) => {
    if (lod === 0) { C.prism(trim(l), grow(P, 0.6 * s), yy - 2.5 * s, yy + 0.5, { top: roof }); return; }
    C.prism(trim(l * 0.8), grow(P, 0.35 * s), yy - 3.2 * s, yy - 1.6 * s, { top: false });
    C.loft(trim(l * 0.7), grow(P, 0.35 * s), yy - 1.6 * s, grow(P, 1.3 * s), yy - 0.8 * s);
    C.prism(trim(l * 1.2), grow(P, 1.3 * s), yy - 0.8 * s, yy + 0.4 * s, { top: roof });
  };
  const band = (P, yy, t = 0.8, g = 0.5, l = 1) => C.prism(trim(l), grow(P, g), yy, yy + t, { top: lod > 0 ? trim(0.3) : false, under: lod > 1 ? trim(0.4) : null });
  const plant = (cx, yy, cz, pw, pd) => {
    const ph = 4 + r() * 5; C.box(dark, pw, ph, pd, cx, yy, cz, { top: roof });
    if (lod > 0) for (let i = 0; i < 3; i++) C.box(dark, 3 + r() * 4, 2 + r() * 2, 3 + r() * 3, cx + (r() - 0.5) * pw * 1.6, yy, cz + (r() - 0.5) * pd, { top: roof });
    if (r() < 0.25 || o.spire) { const mh = o.spire ? 30 : 10 + r() * 12; C.strut(trim(0.6), [cx, yy + ph, cz], [cx, yy + ph + mh, cz], o.spire ? 1.6 : 0.5, 0.15, 5); C.dot(cx, yy + ph + mh + 0.5, cz, [3, 0.2, 0.1], 1.6); }
  };
  const podium = (pw, pd, ph = 12 + r() * 8) => {
    if (keep || o.podium === false) return;
    const P = chamfer(pw, pd, 4), S = { s: STY.podium, seed, occ: 0.35, fit: true, l: mul(wc, 0.3) };
    C.prism(lod ? S : { ...wall(0, ph), occ: 0.5 }, P, 0, ph, { top: roof });
    if (lod) { band(P, ph - 0.5, 1.2, 0.6, 1.2); if (C.lit && r() < 0.6) C.prism(lamp(neon, 1.6), grow(P, 0.7), ph - 2.2, ph - 1.6, { top: false }); }
  };

  // A slab with articulated ends, piers and a crown.
  const slab = (sw, sd, sh, cx = 0, cz = 0, main = true) => C.at(cx, 0, cz, 0, () => {
    const crownH = classic && !keep ? Math.min(18, Math.max(9, sh * 0.12)) : 0, top = sh - crownH;
    let P;
    if (glassy || (!classic && r() < 0.5)) P = chamfer(sw, sd, Math.min(sd * 0.25, 5));
    else if (lod && sw > 40 && !keep) {
      // projecting end pavilions and centre bay
      const e = sw * 0.14, c = sw * 0.16, g = 2.2, a = sw / 2, b = sd / 2;
      const front = [[-a, b + g], [-a + e, b + g], [-a + e, b], [-c, b], [-c, b + g], [c, b + g], [c, b], [a - e, b], [a - e, b + g], [a, b + g]];
      P = [...front, ...front.slice().reverse().map(p => [p[0], -p[1]])];
    } else P = rect(sw, sd);
    const W = wall(0, top);
    if (lod && !glassy && sh > 60) {
      // a mechanical floor breaks the shaft
      const mid = top * (0.45 + r() * 0.2);
      C.prism(W, P, 0, mid, { top: false }); C.prism({ ...dark, l: mul(wc, 0.15) }, grow(P, -0.4), mid, mid + 3.5, { top: false }); C.prism(W, P, mid + 3.5, top, { top: false });
      band(P, mid - 0.6, 0.8, 0.4); band(P, mid + 3.3, 0.8, 0.4);
    } else C.prism(W, P, 0, top, { top: false });
    // piers
    if (lod && !glassy) {
      const n = Math.max(2, Math.round(sw / (classic ? 14 : 10))), pw = classic ? 1.8 : 1.0, g = keep ? 0.5 : 0.9;
      const S = { s: STY.stone, t: trimC, seed, l: wash(wc, 0, top, wk * 1.3, { base: 0.18 }) };
      for (let i = 0; i <= n; i++) {
        const px = -sw / 2 + pw / 2 + (sw - pw) * i / n, out = P.length > 8 && (Math.abs(px) > sw * 0.36 || Math.abs(px) < sw * 0.16) ? 2.2 : 0;
        const ph = keep && Math.abs(px) < 26 ? top - 16 : top;
        for (const s of [-1, 1]) C.box(S, pw, ph, g * 2, px, 0, s * (sd / 2 + out), { top: false });
      }
    } else if (lod && glassy) {
      const S = trim(1.6, { t: mul(trimC, 0.9) });
      for (const s of [-1, 1]) C.box(S, 1.2, top, sd * 0.5, s * sw / 2, 0, 0, { top: false });
      if (lod > 1 || o.hero) for (let i = 1; i < 6; i++) for (const s of [-1, 1]) C.box(S, 0.5, keep ? top - 16 : top, 1.2, -sw / 2 + 5 + (sw - 10) * i / 6, 0, s * sd / 2, { top: false });
    }
    if (classic && keep) { band(P, sh - 16, 1, 0.5, 1.4); cornice(P, sh + 3, 1.2); C.prism(W, P, sh, sh + 3, { top: false }); if (main) crown(sw, sd, sh + 3); }
    else if (classic) {
      band(P, top - 1, 1.4, 0.8, 1.5);
      const cr = { s: STY.crown, seed, occ: 0.75, fit: true, l: wash(wc, top, sh, wk * 1.5, { base: 0.6, up: 0.8, down: 0.2 }), t: mixc(WHITE, mul(trimC, 1.6), 0.3) };
      if (lod) C.prism(cr, P, top, sh, { top: false }); else C.prism(wall(top, sh, { base: 0.8 }), P, top, sh, { top: false });
      cornice(P, sh, lod ? 1.3 : 1);
      if (main) crown(sw, sd, sh);
    } else {
      C.prism(trim(1.4), grow(P, 0.3), sh, sh + 2.5, { top: roof });
      if (C.lit) C.prism(lamp(neon, lod ? 2.4 : 1.8), grow(P, 0.45), sh - 1.2, sh - 0.4, { top: false });
      if (o.strips && C.lit) for (const s of [-1, 1]) for (const t of [-1, 1]) { const c = glassy ? 2.2 : 0; C.box(lamp(neon, 1.8), 0.7, sh - 14, 0.7, s * (sw / 2 - c), 12, t * (sd / 2 - c), { top: false }); }
      if (main) {
        const q = r();
        if (glassy && q < 0.4 && lod) { // a raked glass crown
          const A = chamfer(sw * 0.96, sd * 0.9, 3), B = A.map(p => [p[0] * 0.7 + sw * 0.12, p[1] * 0.5]);
          C.loft({ ...wall(sh, sh + 16, { base: 1.2 }), l: mul(mixc(wc, neon, 0.5), 0.8) }, A, sh + 2.5, B, sh + 14 + r() * 10, { top: roof });
        } else if (q < 0.7) { C.prism({ ...dark, l: mul(mixc(wc, neon, 0.6), 0.9) }, chamfer(sw * 0.6, sd * 0.7, 2), sh + 2.5, sh + 9, { top: roof }); if (C.lit) C.prism(lamp(neon, 1.8), grow(chamfer(sw * 0.6, sd * 0.7, 2), 0.2), sh + 8.4, sh + 9, { top: false }); }
        else plant(0, sh + 2.5, 0, sw * 0.4, sd * 0.55);
      }
    }
  });
  // What sits on a classical tower.
  const crown = (sw, sd, sh) => {
    const q = o.crown ?? r.pick(['attic', 'attic', 'pediment', 'cupola', 'mansard', 'flat', 'flat']);
    const T = trim(1.2);
    if (q === 'flat') { C.prism(trim(0.8), rect(sw - 2, sd - 2), sh, sh + 2.5, { top: roof }); plant(sw * 0.1, sh + 2.5, 0, sw * 0.3, sd * 0.5); }
    else if (q === 'pediment' && lod) {
      const pw = Math.min(sw * 0.4, 40), ph = pw * 0.2, pd = sd + 1;
      C.box(T, pw, 3, pd, 0, sh, 0);
      pediment(C, trim(1.6), pw + 2, ph, pd + 1, sh + 3, roof);
      for (const s of [-1, 1]) C.box(trim(1), sw * 0.12, 5, sd * 0.8, s * (sw / 2 - sw * 0.08), sh, 0);
    } else if (q === 'cupola' && lod) {
      const R = Math.min(sd * 0.42, 11); C.box(T, R * 2.6, 6, R * 2.3, 0, sh, 0);
      cupola(C, 0, sh + 6, 0, R, T, { s: STY.crown, seed, occ: 0.9, l: mul(wc, wk * 1.6) }, { s: STY.stone, t: col(r.pick(['#5a7a70', '#b08a48', '#6a7480'])), l: mul(wc, 0.5), seed });
    } else if (q === 'mansard') {
      const A = rect(sw - 1, sd - 1), B = rect(sw - 10, sd - 9);
      C.loft({ s: STY.stone, t: col(r.pick(['#4e6a66', '#5a5e68', '#7a4a38'])), l: wash(wc, sh, sh + 9, 0.7, { base: 0.1, up: 1, down: 0 }), seed }, A, sh, B, sh + 9, { top: roof });
    } else {
      const aw = sw * (0.3 + r() * 0.3), ah = 6 + r() * 8, P = rect(aw, sd * 0.75);
      C.prism(lod ? { s: STY.crown, seed, occ: 0.6, fit: true, l: mul(wc, wk * 1.3) } : trim(1.2), P, sh, sh + ah, { top: false }); cornice(P, sh + ah, 0.8);
      if (o.spire) C.loft(trim(1.5), chamfer(8, 8, 2), sh + ah, chamfer(0.6, 0.6, 0.2), sh + ah + 30);
      else if (lod) plant(sw * 0.36, sh, 0, 8, 8);
    }
  };

  if (shape === 'curve') {
    const R = w * 0.9, a = 0.6, n = lod ? 16 : 8, arcP = (g = 0, a1 = a, inset = 0) => {
      const pts = [];
      for (let i = 0; i <= n; i++) { const t = -a1 + 2 * a1 * i / n; pts.push([Math.sin(t) * (R + g), R - Math.cos(t) * (R + g)]); }
      for (let i = n; i >= 0; i--) { const t = -a1 + 2 * a1 * i / n; pts.push([Math.sin(t) * (R - d - g + inset), R - Math.cos(t) * (R - d - g + inset)]); }
      return pts;
    };
    const P = arcP(), W = wall(0, h);
    C.prism(W, P, 0, h, { smooth: true, top: false });
    if (lod) for (let i = 1; i < 4; i++) C.prism(trim(1.1), arcP(0.4), h * i / 4, h * i / 4 + 1, { top: false, smooth: true });
    if (lod && !glassy) for (let i = 0; i <= 8; i++) { const t = -a + 2 * a * i / 8; C.at(Math.sin(t) * (R - d / 2), 0, R - Math.cos(t) * (R - d / 2), -t, () => C.box({ s: STY.stone, t: trimC, seed, l: wash(wc, 0, h, wk * 1.3, { base: 0.2 }) }, i % 8 ? 1.6 : 5, h, d + 1.6, 0, 0, 0, { top: i % 8 ? false : roof })); }
    if (classic && lod) { C.prism({ s: STY.crown, seed, occ: 0.7, fit: true, l: mul(wc, wk * 1.4) }, arcP(-0.5, a * 0.98), h, h + 9, { smooth: true, top: false }); C.prism(trim(1.5), arcP(1), h - 1, h + 0.5, { top: roof }); C.prism(trim(1.6), arcP(0.8, a * 0.98), h + 9, h + 11, { top: roof }); }
    else { C.prism(trim(1.4), arcP(0.4), h, h + 3, { smooth: true, top: roof }); if (C.lit) C.prism(lamp(neon, 2.4), arcP(0.6), h - 1.5, h - 0.6, { top: false, smooth: true }); }
    const lift = classic && lod ? 11 : 3;
    C.prism(classic ? trim(1.3) : { ...dark, l: mul(mixc(wc, neon, 0.5), 0.8) }, arcP(-4, a * 0.4), h + lift, h + lift + 7, { top: roof });
    if (!keep && o.podium !== false) podium(w * 1.1, d + 30);
  } else if (shape === 'round') {
    const R = w / 2.4, seg = lod ? 28 : 14, W = wall(0, h);
    C.lathe(W, [[R, 0], [R, h * 0.3], [R, h * 0.7], [R, h]], 0, 0, 0, seg, { fit: true });
    if (lod) for (let i = 1; i < 8; i++) C.lathe(trim(1), [[R, 0], [R + 0.8, 0.2], [R + 0.8, 1], [R, 1.2]], 0, h * i / 8, 0, seg);
    C.lathe(trim(1.5), [[R, 0], [R + 1.2, 1], [R + 1.2, 3.5], [0, 3.5]], 0, h, 0, seg);
    if (C.lit) C.lathe(lamp(neon, 2.4), [[R + 1.4, 1.5], [R + 1.4, 2.5]], 0, h, 0, seg);
    C.lathe({ ...wall(h, h + 14, { base: 1 }), l: mul(wc, wk * 1.3) }, [[R * 0.7, 0], [R * 0.7, 10]], 0, h + 3.5, 0, seg, { fit: true });
    C.lathe(trim(1.4), [[R * 0.75, 0], [R * 0.75, 1.5], [R * 0.4, 6], [R * 0.1, 9], [0, 9.5]], 0, h + 13.5, 0, seg);
    if (o.spire || r() < 0.4) { C.strut(trim(1), [0, h + 22, 0], [0, h + 50, 0], 1.2, 0.2, 5); C.dot(0, h + 51, 0, [6, 0.4, 0.2], 2.2); }
  } else if (shape === 'y') {
    for (let i = 0; i < 3; i++) C.at(0, 0, 0, i * TAU / 3 + PI / 2, () => slab(w, d, h, -w / 2, 0, false));
    const R = d * 0.75, P = ngon(R, 6, 0, 0, R, PI / 6);
    C.prism(wall(0, h + 10, { base: 0.5 }), P, 0, h + 10, { top: false }); cornice(P, h + 10, 1.2, 1.6);
    C.loft(trim(1.8), ngon(R * 0.8, 6, 0, 0, R * 0.8, PI / 6), h + 10, ngon(R * 0.3, 6, 0, 0, R * 0.3, PI / 6), h + 22, { top: roof });
    C.strut(trim(1.5), [0, h + 22, 0], [0, h + 46, 0], 1.5, 0.2, 5); C.dot(0, h + 47, 0, [6, 0.4, 0.2], 2.4);
    if (!keep) C.prism({ s: STY.podium, seed, occ: 0.6, fit: true, l: mul(wc, 0.5) }, ngon(w * 0.8, 12), 0, 14, { top: roof });
  } else if (shape === 'step') {
    slab(w, d, h * 0.82, 0, 0, false);
    const P = chamfer(w * 0.68, d * 0.82, 2.5), y0 = h * 0.82;
    C.prism(wall(y0, h, { base: 0.5, up: 1 }), P, y0, h, { top: false });
    if (classic) cornice(P, h, 1); else { C.prism(trim(1.5), grow(P, 0.3), h, h + 2, { top: roof }); if (C.lit) C.prism(lamp(neon, 2.4), grow(P, 0.5), h - 1, h - 0.2, { top: false }); }
    const P2 = chamfer(w * 0.36, d * 0.6, 2); C.prism(trim(1.6), P2, h, h + 9, { top: roof });
    C.loft(trim(1.8), P2, h + 9, chamfer(w * 0.12, d * 0.25, 1), h + 18, { top: roof });
    if (o.spire || r() < 0.35) { C.strut(trim(1.5), [0, h + 18, 0], [0, h + 44, 0], 1.4, 0.2, 5); C.dot(0, h + 45, 0, [6, 0.4, 0.2], 2.2); }
    if (!keep) C.prism(wall(0, h * 0.3), rect(w * 1.4, d * 1.25), 0, h * 0.3, { top: roof });
    podium(w * 1.5, d + 24);
  } else if (shape === 'twin') {
    for (const s of [-1, 1]) slab(w * 0.42, d, h * (s > 0 ? 0.86 : 1), s * w * 0.3, 0);
    C.box(wall(0, 30), w * 0.3, 30, d * 0.8, 0, 0, 0); podium(w * 1.15, d + 26);
  } else {
    slab(w, d, h);
    if (!keep && lod && r() < 0.6) slab(w * 0.3, d * 0.9, h * (0.5 + r() * 0.25), (r() < 0.5 ? -1 : 1) * w * 0.62, -2, false);
    podium(w * 1.2, d + 26);
  }
  // beacons on the roof corners
  if (C.lit && h > 110 && r() < 0.5 && shape !== 'y' && shape !== 'round') for (const s of [-1, 1]) C.dot(s * w * 0.45, h + 4, 0, [2.5, 0.15, 0.1], 1.4);
  C._roof = null;
}

function pediment(C, S, w, h, d, y, roof) {
  const a = w / 2, b = d / 2;
  C.poly(S, [[-a, y, b], [a, y, b], [0, y + h, b]]); C.poly(S, [[a, y, -b], [-a, y, -b], [0, y + h, -b]]);
  const R = { ...S, t: mul(S.t, 0.8), l: Array.isArray(S.l) ? mul(S.l, 0.4) : S.l };
  C.poly(R, [[a, y, b], [a, y, -b], [0, y + h, -b], [0, y + h, b]]); C.poly(R, [[-a, y, -b], [-a, y, b], [0, y + h, b], [0, y + h, -b]]);
  for (const s of [-1, 1]) { C.strut(S, [-a, y, s * b], [0, y + h, s * b], 0.7); C.strut(S, [a, y, s * b], [0, y + h, s * b], 0.7); }
}
function cupola(C, x, y, z, R, T, drum, dome) {
  C.lathe(T, [[R * 1.1, 0], [R * 1.1, R * 0.25], [R, R * 0.3]], x, y, z, 16);
  C.lathe(drum, [[R, 0], [R, R * 0.9]], x, y + R * 0.3, z, 16, { fit: true });
  for (let i = 0; i < 12; i++) { const t = i / 12 * TAU; C.strut(T, [x + Math.sin(t) * R * 1.04, y + R * 0.3, z + Math.cos(t) * R * 1.04], [x + Math.sin(t) * R * 1.04, y + R * 1.2, z + Math.cos(t) * R * 1.04], R * 0.06); }
  C.lathe(T, [[R, 0], [R * 1.12, R * 0.05], [R * 1.12, R * 0.18], [R, R * 0.2]], x, y + R * 1.2, z, 16);
  const prof = []; for (let i = 0; i <= 6; i++) { const t = i / 6 * PI * 0.46; prof.push([Math.cos(t) * R, Math.sin(t) * R * 1.15]); }
  C.lathe(dome, prof, x, y + R * 1.4, z, 16);
  C.lathe(T, [[R * 0.16, 0], [R * 0.16, R * 0.4], [R * 0.2, R * 0.42], [0, R * 0.9]], x, y + R * 2.5, z, 8);
}

// A palace front: long wings around a taller centre with a colonnade and pediment.
export function palace(k, x, z, w, d, h, o = {}) {
  const C = city(k, o.night ?? k.night); C.begin(x, o.y || 0, z, o.ry || 0, o.far ?? true);
  const wc = col(o.wash || '#b8d8ff'), wk = o.wk ?? 1, stone = col(o.stone || '#e4e0d8'), seed = 3.3;
  const T = (l = 1) => ({ s: STY.stone, t: stone, seed, l: mul(wc, wk * l) });
  const roof = { s: STY.roof, t: col('#a0a0a0'), seed }; C._roof = roof;
  const W = (y0, y1) => ({ s: STY.palace, seed, occ: 0.4, fitU: true, t: [0.95, 0.97, 1], l: wash(wc, y0, y1, wk * 0.8, { base: 0.3 }) });
  const colS = (y0, y1) => ({ s: STY.colonnade, seed, occ: 0.7, fit: true, l: wash(wc, y0, y1, wk * 1.3, { base: 0.7, up: 0.6, down: 0.1 }) });
  const crS = (y0, y1) => ({ s: STY.crown, seed, occ: 0.8, fit: true, t: [1.05, 1.1, 1.2], l: wash(wc, y0, y1, wk * 1.3, { base: 0.7, up: 0.6, down: 0.1 }) });
  const corn = (P, y, s = 1) => { C.prism(T(0.9), grow(P, 0.4 * s), y - 3 * s, y - 1.5 * s, { top: false }); C.loft(T(0.8), grow(P, 0.4 * s), y - 1.5 * s, grow(P, 1.6 * s), y - 0.6 * s); C.prism(T(1.6), grow(P, 1.6 * s), y - 0.6 * s, y + 0.6 * s, { top: roof }); };
  const wingH = h * 0.78, ch = 20;
  const body = (bw, bd, bh, cx, cz, tall) => C.at(cx, 0, cz, 0, () => {
    const P = rect(bw, bd), c0 = bh - ch;
    C.prism(W(0, c0), P, 0, c0, { top: false });
    for (let i = 1; i < 3; i++) C.prism(T(1), grow(P, 0.5), c0 * i / 3, c0 * i / 3 + 1.2, { top: false });
    C.prism(T(1.5), grow(P, 1.2), c0 - 1.5, c0 + 0.5, { top: T(0.5), under: T(0.6) });
    C.prism(tall ? colS(c0, bh) : crS(c0, bh), grow(P, -0.6), c0, bh, { top: false });
    if (tall) { // free-standing columns in front of the photographed ones
      const n = Math.round(bw / 5);
      for (const s of [-1, 1]) for (let i = 0; i <= n; i++) { const px = -bw / 2 + bw * i / n; C.lathe({ s: STY.stone, t: stone, seed, l: wash(wc, c0, bh, wk * 1.8, { base: 0.6, up: 0.8, down: 0 }) }, [[1.1, 0], [1.0, ch * 0.5], [0.85, ch - 1.5], [1.3, ch - 0.5], [1.3, ch]], px, c0, s * (bd / 2 + 0.6), 8); }
    }
    const n = Math.round(bw / 12);
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) C.box({ s: STY.stone, t: stone, seed, l: wash(wc, 0, c0, wk * 1.3, { base: 0.4 }) }, 2, c0, 2, -bw / 2 + 1 + (bw - 2) * i / n, 0, s * bd / 2, { top: false });
    corn(grow(P, tall ? 1.2 : 0), bh, 1.3);
  });
  body(w, d, wingH, 0, 0, false);
  body(w * 0.36, d + 8, h, 0, 0, true);
  for (const s of [-1, 1]) { body(w * 0.14, d + 6, wingH + 8, s * (w / 2 - w * 0.07), 0, false); cupola(C, s * (w / 2 - w * 0.07), wingH + 8.5, 0, 6, T(1.5), crS(wingH, wingH + 20), { s: STY.stone, t: col('#6a8a84'), l: mul(wc, 0.7), seed }); }
  C.box(T(1.2), w * 0.3, 4, d + 6, 0, h + 0.5, 0);
  pediment(C, T(1.7), w * 0.32, w * 0.065, d + 8, h + 4.5, roof);
  C.prism({ s: STY.podium, seed, occ: 0.7, fit: true, l: mul(wc, 0.6) }, chamfer(w * 1.15, d + 40, 5), 0, 14, { top: roof });
  C._roof = null;
}

// The plain shaft of the building one stands on.
export function shaft(k, x, z, w, d, y0, y1, style = 'palace', o = {}) {
  const C = city(k, o.night ?? k.night); C.begin(x, y0, z, o.ry || 0, true);
  const h = y1 - y0, wc = col(o.wash || '#ffd0a0'), P = rect(w, d), T = { s: STY.stone, t: col(STY[style].trim), l: mul(wc, 0.5) };
  C.prism({ s: STY[style], seed: x * 0.1, occ: 0.35, l: wash(wc, 0, h, 0.5) }, P, 0, h, { top: false });
  for (let y = 12; y < h - 4; y += 14) C.prism(T, grow(P, 0.3), y, y + 0.8, { top: false });
}

// ---------------------------------------------------------------- landmarks
export function lattice(k, x, y, z, h = 160, o = {}) {
  const C = city(k, o.night ?? k.night), s = h / 160, near = !o.far || Math.hypot(x, z) < 900; C.begin(x, y, z, o.ry ?? 0.4, o.far);
  const gold = col('#ffb050'), S = { s: STY.stone, t: col('#6e6254'), l: yy => mul(gold, 1.5 + 0.8 * Math.sin(yy / h * 9)), seed: 1 };
  const D = { s: STY.stone, t: col('#5a5046'), l: mul(gold, 0.9), seed: 1 };
  const H = h * 0.9, W = t => (1.6 + 27 * (1 - t) ** 2.7) * s, Y = t => t * H;
  const leg = t => (1.2 + 7 * (1 - t) ** 1.6) * s; // half width of one leg
  const N = near ? 16 : 10, t1 = 0.36;
  const corner = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  for (const [sx, sz] of corner) {
    // each leg is a braced box girder up to the second platform
    const P = (t, i) => { const c = W(t) - leg(t), l = leg(t), q = corner[i]; return [sx * c + q[0] * l, Y(t), sz * c + q[1] * l]; };
    const M = near ? 8 : 5;
    for (let i = 0; i < 4; i++) for (let j = 0; j < M; j++) {
      const a = t1 * j / M, b = t1 * (j + 1) / M;
      C.strut(S, P(a, i), P(b, i), 0.9 * s * (1.2 - a), 0.9 * s * (1.2 - b), 4);
      C.strut(D, P(a, i), P(b, (i + 1) % 4), 0.35 * s, 0.3 * s, 3);
      if (near) { C.strut(D, P(a, (i + 1) % 4), P(b, i), 0.35 * s, 0.3 * s, 3); C.strut(D, P(b, i), P(b, (i + 1) % 4), 0.3 * s, 0.3 * s, 3); }
    }
  }
  const Q = (t, i) => [corner[i][0] * W(t), Y(t), corner[i][1] * W(t)];
  for (let j = 0; j < N; j++) {
    const a = t1 + (1 - t1) * j / N, b = t1 + (1 - t1) * (j + 1) / N, r = (1.0 - a * 0.6) * s;
    for (let i = 0; i < 4; i++) {
      C.strut(S, Q(a, i), Q(b, i), r, r * 0.95, 4);
      C.strut(D, Q(a, i), Q(b, (i + 1) % 4), 0.4 * s, 0.35 * s, 3); C.strut(D, Q(a, (i + 1) % 4), Q(b, i), 0.4 * s, 0.35 * s, 3);
      if (near) C.strut(D, Q(b, i), Q(b, (i + 1) % 4), 0.3 * s, 0.3 * s, 3);
    }
  }
  // arches between the legs
  if (near) for (let f = 0; f < 4; f++) C.at(0, 0, 0, f * PI / 2, () => {
    const span = W(0.05) - leg(0.05) * 1.6, pts = [];
    for (let i = 0; i <= 10; i++) { const u = i / 5 - 1, t = 0.04 + 0.12 * Math.sqrt(Math.max(0, 1 - u * u)); pts.push([u * span, Y(t), W(t) - 1]); }
    for (let i = 0; i < 10; i++) C.strut(S, pts[i], pts[i + 1], 0.6 * s, 0.6 * s, 4);
  });
  for (const [t, g, th] of [[0.18, 1.12, 5], [t1, 1.25, 4], [0.86, 1.9, 4]]) {
    const w = W(t) * 2 * g;
    C.box(S, w, th * 0.4 * s, w, 0, Y(t), 0, { top: D, under: D });
    C.box({ s: STY.podium, seed: 2, occ: 1, l: mul(gold, 1), t: col('#c8b8a0') }, w * 0.86, th * 0.8 * s, w * 0.86, 0, Y(t) + th * 0.4 * s, 0, { top: false });
    C.box(S, w * 0.95, th * 0.25 * s, w * 0.95, 0, Y(t) + th * 1.2 * s, 0, { top: D });
  }
  C.lathe(S, [[3 * s, 0], [2.4 * s, 4 * s], [1 * s, 7 * s], [0.3 * s, h - H + 6 * s]], 0, H - 2, 0, 8);
  C.dot(0, h + 5 * s, 0, [8, 7, 5], 3);
  if (C.lit) for (let i = 0; i < 40; i++) { const t = C.r() * 0.95, q = Q(t, i % 4); C.dot(q[0], q[1], q[2], [5, 3.2, 1.2], 1.4); }
}

export function pyramid(k, x, y, z, w = 180, o = {}) {
  const C = city(k, o.night ?? k.night); C.begin(x, y, z, o.ry || 0, o.far);
  const h = w * 0.6, A = rect(w, w), B = rect(1, 1);
  C.loft({ s: STY.dark, t: [0.5, 0.5, 0.55], occ: 0.35, seed: 5, l: [0.03, 0.03, 0.05] }, A, 0, B, h);
  const E = { s: C.lit ? STY.lamp : STY.stone, t: col('#8a8478'), l: col('#ffe0a0', 2.2) };
  for (const [px, pz] of A) C.strut(E, [px, 0, pz], [0, h, 0], 1.1, 0.6, 4);
  C.loft({ s: STY.lamp, t: col('#c8c0b0'), l: [4, 4, 4.5] }, rect(w * 0.08, w * 0.08), h * 0.92, rect(0.5, 0.5), h + 0.5);
  for (const s of [-1, 1]) C.at(0, 0, 0, s > 0 ? 0 : PI / 2, () => C.box({ s: STY.precast, seed: 4, occ: 0.4, l: wash(col('#ffc888'), 0, 30, 0.6) }, w * 0.7, 28, 20, 0, 0, w * 0.62));
}

export function needle(k, x, y, z, h = 300, o = {}) {
  const C = city(k, o.night ?? k.night); C.begin(x, y, z, 0, o.far);
  const s = h / 300, wc = col('#c8dcff'), S = { s: STY.stone, t: col('#d8d4cc'), l: wash(wc, 0, h, 1.0, { base: 0.25, up: 0.8, down: 0.8 }), seed: 2 };
  const top = h * 0.76;
  C.lathe(S, [[8 * s, 0], [7 * s, top * 0.5], [6 * s, top]], 0, 0, 0, 12);
  for (let i = 0; i < 3; i++) C.at(0, 0, 0, i * TAU / 3, () => {
    const n = 6; for (let j = 0; j < n; j++) { const f = t => [0, top * 0.85 * t, (7 + 20 * (1 - t) ** 1.8) * s]; C.strut(S, f(j / n), f((j + 1) / n), (4 - 2 * j / n) * s, (4 - 2 * (j + 1) / n) * s, 4); }
  });
  const G = { s: STY.blue, occ: 0.9, seed: 6, l: col('#80c0ff', 0.6) }, L = (c, i = 2.5) => ({ s: C.lit ? STY.lamp : STY.stone, t: col('#b8b8b8'), l: col(c, i) });
  C.at(0, top, 0, 0, () => {
    const sc = p => p.map(([r, yy]) => [r * s, yy * s]);
    C.lathe(S, sc([[6, -8], [12, 0], [19, 6], [21, 9]]), 0, 0, 0, 20);
    C.lathe(G, sc([[21, 9], [23, 15]]), 0, 0, 0, 20, { fit: true });
    C.lathe(L('#ff70c0'), sc([[23.3, 15], [23.3, 16.5]]), 0, 0, 0, 20);
    C.lathe(G, sc([[22, 16.5], [22, 22]]), 0, 0, 0, 20, { fit: true });
    C.lathe(S, sc([[23, 22], [23, 24], [17, 27]]), 0, 0, 0, 20);
    C.lathe(L('#60c0ff'), sc([[17.5, 27], [17.5, 29]]), 0, 0, 0, 20);
    C.lathe(S, sc([[16, 29], [12, 34], [5, 37], [3, 40]]), 0, 0, 0, 16);
    C.lathe(S, sc([[2.6, 40], [1.4, 60], [0.3, 78]]), 0, 0, 0, 8);
    C.dot(0, 79 * s, 0, [8, 0.5, 0.3], 3);
  });
}

export function wheel(k, x, y, z, r = 70, o = {}) {
  const C = city(k, o.night ?? k.night); C.begin(x, y + r + 12, z, o.ry || 0, o.far);
  const c = col(o.color || '#ff5aa0'), S = { s: C.lit ? STY.lamp : STY.stone, t: col('#e4e4e4'), l: mul(c, 2.2) }, F = { s: STY.stone, t: col('#d0d0d0'), l: mul(c, 0.5) };
  const n = 36, P = (i, rr, zz = 0) => { const a = i / n * TAU; return [Math.cos(a) * rr, Math.sin(a) * rr, zz]; };
  for (let i = 0; i < n; i++) {
    for (const zz of [-2.5, 2.5]) C.strut(S, P(i, r, zz), P(i + 1, r, zz), 0.8, 0.8, 4);
    C.strut(F, P(i, r - 6), P(i + 1, r - 6), 0.5, 0.5, 3); C.strut(F, P(i, r, 2.5), P(i, r - 6), 0.3, 0.3, 3);
    if (i % 2 === 0) { C.strut(F, [0, 0, i % 4 ? 6 : -6], P(i, r - 6), 0.25, 0.25, 3); const p = P(i, r + 3.5); C.box({ s: STY.blue, occ: 1, seed: i, l: [1.2, 1.0, 0.9] }, 4, 3.5, 5, p[0], p[1] - 1.7, 0, { top: F }); C.dot(p[0], p[1], 3, mul(c, 4), 2); }
  }
  C.strut(F, [0, 0, -8], [0, 0, 8], 4, 4, 10);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) C.strut(F, [0, 0, sz * 7], [sx * r * 0.45, -r - 12, sz * 16], 1.6, 2.2, 6);
}

// ---------------------------------------------------------------- lights
// Points of light. In focus they are pinpricks; when the lens is defocused they open into discs.
function glitter(k, list, gain) {
  const n = list.length, P = new Float32Array(n * 3), Cc = new Float32Array(n * 4), Mv = new Float32Array(n * 4), r = random(31);
  list.forEach((d, i) => { P.set(d.slice(0, 3), i * 3); Cc.set(d.slice(3, 7), i * 4); Mv.set([d[7], d[8], d[9], r()], i * 4); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.BufferAttribute(Cc, 4)); g.setAttribute('aM', new THREE.BufferAttribute(Mv, 4));
  const U = { uT: { value: 0 }, uH: { value: 540 }, uB: { value: 0 }, uG: { value: gain * (k.cityGlow ?? 1) } };
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aC; attribute vec4 aM; uniform float uT, uH, uB, uG; varying vec3 vC; varying float vB;
void main() {
  vec3 p = position;
  if (aM.z != 0.0) { float L = 400.0; p.xz += aM.xy * (mod(uT * aM.z + aM.w * L, L) - L * 0.5); }
  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
  float px = aC.w * projectionMatrix[1][1] * uH * 0.5 / max(-mv.z, 1.0);
  float lo = max(1.6, uH / 400.0), sharp = max(px, lo);
  // only the brighter lights survive as discs
  float lum = max(aC.r, max(aC.g, aC.b));
  float keep = smoothstep(1.0, 3.0, lum) * step(0.4, fract(aM.w * 7.13)) * step(aC.r * 0.2, aC.g);
  float disc = uB * uH * (0.018 + 0.022 * fract(aM.w * 3.7));
  float size = mix(sharp, max(sharp, disc), keep);
  float tw = 0.85 + 0.15 * sin(uT * (1.0 + aM.w * 3.0) + aM.w * 40.0);
  float e = min(1.0, px / lo * 1.3 + 0.25);
  vB = uB * keep;
  vC = aC.rgb * uG * tw * mix(e * (1.0 - 0.6 * uB), 0.22 + 0.16 * fract(aM.w * 5.1), vB);
  gl_PointSize = min(size, 96.0);
}`,
    fragmentShader: `varying vec3 vC; varying float vB;
void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
  float pt = exp(-d * d * 4.0); float disc = smoothstep(1.0, 0.82, d) * (0.75 + 0.35 * smoothstep(0.5, 0.9, d));
  gl_FragColor = vec4(vC * mix(pt, disc, vB), 1.0); }` });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 3; pts.userData.hgIgnore = true; pts.name = 'glitter';
  const v2 = new THREE.Vector2();
  pts.onBeforeRender = rr => { const t = rr.getRenderTarget(); U.uH.value = t ? t.height : rr.getDrawingBufferSize(v2).y; };
  let b = 0;
  const off = k.R.before?.(f => {
    U.uT.value = (f.time ?? k.time) % 3600;
    const S = k.R.settings || {}, user = S.dof === false ? 0 : +(S.dof ?? 1), on = k.R.tuning?.on?.dof === false ? 0 : 1;
    const fov = k.R.camera.fov, want = Math.min(1, Math.max(0, ((f.blur || 0) - 0.15) * 1.8)) * Math.min(1.3, Math.max(0.3, 30 / fov)) * user * on * (k.R.look?.dof ?? 1);
    b = f.cut || k.R.capture ? want : b + (want - b) * Math.min(1, (f.dt || 0.016) * 6);
    U.uB.value = Math.min(1, b);
  });
  if (off) k.extra.push({ remove: off });
  k.owned.push(g, m); return pts;
}

// ---------------------------------------------------------------- ground and horizon
export function ground(k, night) {
  const lit = night || k.dusk;
  return k.custom('cityground2' + night, T => {
    const m = new T.MeshStandardMaterial({ map: hold(), roughness: 1, color: night ? 0x1c1c22 : 0xd8d4cc });
    if (lit) { m.emissive.set(0xffffff); m.emissiveMap = hold(); m.emissiveIntensity = night ? 3.5 : 1.2; }
    const job = Promise.all([tex(k, DIR + 'ground', { max: 1024 }), lit ? tex(k, DIR + 'ground_e', { max: 1024 }) : null]).then(([a, e]) => { if (a) m.map = a; if (e) m.emissiveMap = e; });
    k.R.track?.(job);
    m.onBeforeCompile = s => {
      s.uniforms.cN = { value: macro() };
      // each tile is turned and shifted so that the repeat does not show
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D cN;
vec2 gUv(vec2 uv) { vec2 c = floor(uv), f = fract(uv); float h = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453);
  if (h < 0.25) f = vec2(f.y, 1.0 - f.x); else if (h < 0.5) f = 1.0 - f; else if (h < 0.75) f = vec2(1.0 - f.y, f.x); return f; }`)
        .replace('#include <map_fragment>', `vec2 gq = gUv(vMapUv), gx = dFdx(vMapUv), gy = dFdy(vMapUv);
diffuseColor.rgb *= textureGrad(map, gq, gx, gy).rgb * mix(0.75, 1.15, texture2D(cN, vMapUv * 0.13).r);`)
        .replace('#include <emissivemap_fragment>', '#ifdef USE_EMISSIVEMAP\ntotalEmissiveRadiance *= textureGrad(emissiveMap, gq, gx, gy).rgb;\n#endif');
    };
    m.customProgramCacheKey = () => 'obground';
    return m;
  }, { uvs: 1 / 420, noShadow: true });
}

// A photographed horizon around the viewer. Above the horizon it stands on a cylinder of radius r;
// below, it is laid on the ground as seen from `eye`, so that buildings stand in it.
// o: { r, eye, y (ground), reps, horizon (share from the top), aspect, gain, tint, haze, fade, turn, layer, stretch }
export function horizon(k, path, o = {}) {
  const R = o.r || 2200, reps = o.reps || 5, eye = o.eye ?? 1.7, gy = o.y || 0, hz = o.horizon ?? 0.2, aspect = o.aspect || 2.5;
  const span = TAU / reps, H = span / aspect * (o.stretch || 1); // angular height in radians (approx)
  const cx = o.x || 0, cz = o.z || 0, n = 96, rows = [];
  const above = H * hz, below = H * (1 - hz), drop = Math.max(0.5, eye - gy);
  // rows as [radius, height, v, alpha]
  rows.push([R, eye + above * R, 1, 1]);
  const aEdge = Math.atan(drop / R);
  if (o.flat) { rows.push([R, eye, 1 - hz, 1]); rows.push([R, eye - below * R, 0, 1]); if (o.skirt) rows.push([R, eye - below * R - o.skirt, 0.01, 1]); }
  else if (below <= aEdge) rows.push([R, eye - below * R, 0, 1]);
  else {
    rows.push([R, gy + 0.5, 1 - hz - aEdge / H, 1]);
    const stop = Math.min(below, Math.atan(drop / (o.near || 500)));
    for (let i = 1; i <= 8; i++) { const a = aEdge + (stop - aEdge) * (i / 8) ** 1.5; rows.push([drop / Math.tan(a), gy + 0.5, 1 - hz - a / H, i === 8 ? 0 : i === 7 ? 0.5 : 1]); }
  }
  const P = [], UV = [], A = [], I = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = (o.turn || 0) - t * TAU, s = Math.sin(a), c = Math.cos(a), sc = o.mask ? o.mask(a) : 1;
    rows.forEach(([r, y, v, al], j) => {
      P.push(cx + s * r, j === 0 ? eye + (y - eye) * sc : y, cz + c * r); UV.push(t * reps, v); A.push(al);
      if (i && j) { const q = (i - 1) * rows.length + j - 1, w = rows.length; I.push(q, q + 1, q + w + 1, q, q + w + 1, q + w); }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 1)); g.setIndex(I);
  const U = { map: { value: hold() }, uK: { value: new THREE.Vector3(...col(o.tint || '#ffffff', o.gain ?? 1)) }, uHaze: { value: new THREE.Vector4(...col(o.haze || '#b8c8d8', o.hazeK ?? o.gain ?? 1), o.mist || 0) },
    uF: { value: new THREE.Vector3(o.fadeTop || 0, o.fadeLow || 0, o.sat ?? 1) }, uOn: { value: 0 } };
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    vertexShader: 'attribute float aA; varying vec2 vUv; varying float vA; void main(){ vUv = uv; vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform vec3 uK, uF; uniform vec4 uHaze; uniform float uOn; varying vec2 vUv; varying float vA;
void main(){ vec4 t = texture2D(map, vec2(vUv.x, clamp(vUv.y, 0.004, 0.996)));
  vec3 c = mix(vec3(dot(t.rgb, vec3(0.3, 0.59, 0.11))), t.rgb, uF.z) * uK; c = mix(c, uHaze.rgb, uHaze.a);
  float a = t.a * vA * uOn; if (uF.x > 0.0) a *= smoothstep(1.0, 1.0 - uF.x, vUv.y); if (uF.y > 0.0) a *= smoothstep(0.0, uF.y, vUv.y);
  gl_FragColor = vec4(c, a); }` });
  k.R.track?.(tex(k, path).then(t => { if (t) { U.map.value = t; U.uOn.value = 1; } }));
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = o.order ?? -5; mesh.userData.hgIgnore = true; mesh.userData.bake = false; mesh.name = 'horizon';
  const l = o.layer; if (l) { const parent = k.layers[l] ||= Object.assign(new THREE.Group(), { name: l }); if (!parent.parent) k.root.add(parent); parent.add(mesh); } else k.root.add(mesh);
  k.owned.push(g, m); return mesh;
}

// Photographed desert ranges in place of modelled ones.
export function ranges(k, o = {}) {
  const night = o.night ?? k.night, R = Math.min(2600, (o.r || 1800) + (o.depth || 600) * 0.5), y = o.y || 0;
  // the picture's range fills about 0.2 of its width in height
  const reps = o.reps || 5, ang = (o.h || 260) / R, stretch = Math.min(1.6, Math.max(0.5, ang / (TAU / reps / 3.2 * 0.62)));
  const look = k.look, dawn = /dawn/.test(look), dusk = /dusk|golden/.test(look);
  const q = night ? { gain: 0.02, tint: '#8090b0', mist: 0.5, haze: '#0a1218', hazeK: 1 } : dusk ? { gain: 0.35, tint: '#c0a8b0', mist: 0.35, haze: '#4a4a58', hazeK: 1 } : dawn ? { gain: 0.8, tint: '#ffd8c0', mist: 0.3, haze: '#c8b8b8', hazeK: 1.0 } : { gain: o.gain ?? 1.1, tint: o.tint || '#ffffff', mist: o.mist ?? 0.25, haze: o.haze || '#9aaec4', hazeK: o.hazeK ?? 1.4 };
  return horizon(k, DIR + 'range', { r: R, reps, y, eye: y + (o.lift || 0), horizon: 0.8, aspect: 1060 / 330, stretch, flat: true, skirt: 80, turn: (o.seed || 1) * 1.7, layer: o.layer, x: o.x, z: o.z, mask: o.mask, sat: o.sat ?? 0.85, ...q, ...(o.look || {}) });
}

// ---------------------------------------------------------------- the valley
const KINDS = ['gold', 'cream', 'white', 'blue', 'bronze', 'sand', 'silver', 'palace', 'precast', 'ribbon', 'cream', 'teal', 'stripe', 'palace', 'rose', 'dark'];
const ACCENT = ['#ffcc80', '#ffcc80', '#a8d0ff', '#ffffff', '#ffb060', '#80c0ff', '#ff6a90', '#60e0d0', '#ffd8a0', '#c0a0ff'];
const LIGHTS = [['#ffb060', 0.3], ['#ffd8a0', 0.25], ['#fff4e4', 0.2], ['#a8d8ff', 0.12], ['#ff4030', 0.05], ['#60e0ff', 0.04], ['#ff60b0', 0.02], ['#80ffb0', 0.02]];
const pickLight = r => { let t = r(); for (const [c, p] of LIGHTS) if ((t -= p) <= 0) return c; return '#ffd8a0'; };

export function skyline(k, o = {}, beam) {
  const y = o.y ?? -90, r = random(o.seed || 21), night = o.night ?? k.night, opt = { y, far: true, night };
  const dens = k.d >= 3 ? 1 : 0.6, ox = o.x || 0, oz = o.z || 0, high = y < -20, C = city(k, night);
  const taken = [];
  const free = (x, z, rad) => !o.skip?.(x, z) && !taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2] + rad);
  k.in('far', () => {
    k.floor(ground(k, night), -2800, -2800, 2800, 2800, y);
    const heroes = o.heroes || [[-150, -260, 90, 22, 120, 'gold', 'curve'], [170, -330, 70, 24, 140, 'white', 'y'], [-190, -480, 80, 24, 110, 'cream', 'slab'], [210, -560, 90, 26, 150, 'blue', 'curve'], [-120, -700, 60, 30, 130, 'bronze', 'round'], [140, -820, 100, 24, 120, 'rose', 'slab'], [-260, -900, 80, 26, 160, 'teal', 'y'], [300, -1050, 90, 30, 170, 'gold', 'slab']];
    heroes.forEach(([x, z, w, d, h, kind, shape, ry, extra], i) => {
      const X = ox + x, Z = oz + z, a = ry ?? (x < 0 ? 0.5 + r() * 0.6 : -0.5 - r() * 0.6); taken.push([X, Z, w * 0.6]);
      if (shape === 'palace') palace(k, X, Z, w, d, h, { ...opt, ry: a, ...extra });
      else tower(k, X, Z, w, d, h, kind, { ...opt, shape, ry: a, hero: true, style: kind, neon: ACCENT[(i * 3) % ACCENT.length], strips: i % 3 === 0, spire: i === 4, ...extra });
    });
    if (o.landmarks !== false) {
      const L = o.marks || {};
      const lx = ox + (o.lx ?? -160), lz = oz + (o.lz ?? -700); lattice(k, lx, y, lz, o.lh || 190, opt); taken.push([lx, lz, 70]);
      const [px, pz] = L.pyramid || [420, -1300], [nx, nz] = L.needle || [-500, -1500], [wx, wz] = L.wheel || [60, -1150];
      pyramid(k, ox + px, y, oz + pz, 220, opt); if (night && beam) beam(k, [ox + px, y + 132, oz + pz], 900, 5, '#cfe0ff', 0.35); taken.push([ox + px, oz + pz, 150]);
      needle(k, ox + nx, y, oz + nz, 320, opt); taken.push([ox + nx, oz + nz, 50]);
      wheel(k, ox + wx, y, oz + wz, 75, { ...opt, ry: 0.3 }); taken.push([ox + wx, oz + wz, 80]);
    }
    // towers gather in clusters along the boulevard and thin out across the valley
    const want = Math.round((o.count || 70) * dens);
    for (let i = 0, t = 0; i < want && t < want * 6; t++) {
      let x, z;
      if (r() < (o.along ?? 0.55)) { z = oz - 150 - r() * 1500 * (r() < 0.75 ? 1 : -0.6); x = ox + (r() < 0.5 ? -1 : 1) * (110 + r() ** 1.5 * 420); }
      else { const a = (r() - 0.5) * (o.arc || TAU), d = (o.near || 350) + r() ** 1.4 * 1200; x = ox + Math.sin(a) * d; z = oz - Math.cos(a) * d; }
      const d = Math.hypot(x, z); if (d < (o.near || 350) * 0.9 || d > 1900) continue;
      if (o.arc && Math.abs(Math.atan2(x - ox, -(z - oz))) > o.arc / 2) continue;
      const w = 40 + r() * 60; if (!free(x, z, w * (o.gap || 0.7))) continue;
      taken.push([x, z, w * 0.6]); i++;
      const core = Math.max(0, 1 - Math.abs(x - ox) / 700), h = (30 + r() ** 1.5 * 70 + core * r() * 60) * (o.tall || 1);
      tower(k, x, z, w, 18 + r() * 12, h, r.pick(KINDS), { ...opt, ry: (r() < 0.7 ? Math.round(r() * 4) * PI / 2 + (r() - 0.5) * 0.5 : r() * 3), neon: r.pick(ACCENT), shape: r.pick(['slab', 'slab', 'step', 'step', 'twin', 'curve', 'round', 'slab']), strips: r() < 0.2 });
    }
    // low blocks: garages, malls, motels
    const clear = o.clear || (o.near ? o.near * 0.6 : 120);
    const lows = Math.round((high ? 420 : 200) * dens);
    for (let i = 0; i < lows; i++) {
      const a = r() * TAU, d = clear + r() ** 1.3 * 1300, x = Math.round(Math.sin(a) * d / 10) * 10, z = Math.round(Math.cos(a) * d / 10) * 10;
      const w = 25 + r() * 70, dd = 20 + r() * 50, h = 7 + r() ** 2 * 24;
      if (!free(x, z, w * 0.5)) continue;
      C.begin(x, y, z, (r() < 0.85 ? 0 : 0.6) + (r() < 0.5 ? PI / 2 : 0), true);
      const kind = r.pick(['garage', 'office', 'office2', 'precast', 'ribbon', 'podium', 'stone']), wc = col(pickLight(r));
      const S = kind === 'stone' ? { s: STY.stone, t: col(r.pick(['#c8b8a0', '#b0a898', '#d0c8b8', '#a89888'])), l: wash(wc, 0, h, 0.25), seed: r() } : { s: STY[kind], occ: 0.3 + r() * 0.3, seed: r() * 9, uo: r() * 3, l: wash(wc, 0, h, 0.3), fit: kind === 'podium' };
      const roof = { s: STY.roof, t: col(r.pick(['#c8c4bc', '#a8a49c', '#b8b0a0', '#98948c'])), seed: r() };
      C.box(S, w, h, dd, 0, 0, 0, { top: roof });
      if (d < 700 && r() < 0.6) C.box(S, w * 0.5, h * 0.6, dd * 0.6, w * 0.15, h, 0, { top: roof });
      if (C.lit && r() < 0.3) C.box({ s: STY.lamp, t: WHITE, l: col(r.pick(ACCENT), 1.5) }, w * 0.6, 1, 0.6, 0, h - 2, dd / 2 + 0.3, { top: false });
      if (C.lit && r() < 0.5) C.dot((r() - 0.5) * w, h + 1, dd / 2, col(pickLight(r), 3 + r() * 4), 1.5);
    }
    if (C.lit) {
      C.begin(0, y, 0, 0, true);
      // street lamps on a grid, traffic on the boulevard, and the general sparkle of the valley
      const G = 210, reach = 1900, step = k.d >= 3 ? 45 : 70;
      for (let g = -reach; g <= reach; g += G) for (let s = -reach; s <= reach; s += step) for (const [x, z] of [[g + 6, s + r() * 10], [s + r() * 10, g - 6]]) {
        const d = Math.hypot(x, z); if (d < clear * 0.8 || d > reach || o.skip?.(x, z) || r() < 0.25) continue;
        C.dot(x, 9, z, col(r() < 0.7 ? '#ffa850' : '#e8f0ff', 1.5 + r() * 2.5), 1.2);
      }
      for (let i = 0; i < 2600 * dens; i++) {
        const a = r() * TAU, d = clear + Math.sqrt(r()) * (reach - clear), x = Math.sin(a) * d, z = Math.cos(a) * d; if (o.skip?.(x, z)) continue;
        C.dot(x, 2 + r() * 14, z, col(pickLight(r), 1 + r() ** 3 * 7), 1 + r() * 1.5);
      }
      if (!o.clear) {
        for (let i = 0; i < 500 * dens; i++) {
          const s = r() < 0.5, z = oz + 600 - r() * 2400, x = ox + (s ? -1 : 1) * (4 + r() * 12);
          C.dot(x, 1.2, z, s ? [6, 5.4, 4.4] : [6, 0.5, 0.25], 1.3, [0, s ? 1 : -1, 8 + r() * 8]);
        }
        // signs and marquees crowding the boulevard
        for (let i = 0; i < 70 * dens; i++) {
          const z = oz - 120 - r() * 1500, s = r() < 0.5 ? -1 : 1, x = ox + s * (35 + r() * 70), c = col(r.pick(ACCENT));
          if (o.skip?.(x, z)) continue;
          C.begin(x, y, z, r() * 1.5, true);
          const w = 6 + r() * 16, h = 4 + r() * 12, b = 8 + r() * 16;
          C.box({ s: STY.stone, t: [0.3, 0.3, 0.3] }, 1.5, b, 1.5, 0, 0, 0, { top: false });
          C.box({ s: STY.podium, occ: 0.8, seed: i, fit: true, l: mul(c, 1.5), t: mixc(WHITE, c, 0.5) }, w, h, 1.5, 0, b, 0, { top: { s: STY.stone, t: [0.2, 0.2, 0.2] } });
          C.box({ s: STY.lamp, t: WHITE, l: mul(c, 3) }, w + 0.6, 0.8, 2, 0, b + h, 0, { top: false });
          for (let j = 0; j < 4; j++) C.dot((r() - 0.5) * w, b + r() * h, 1.5, mul(c, 5 + r() * 5), 2.5);
        }
      }
    }
  });
  // horizon
  if (high) {
    const eye = o.eye ?? 1.7;
    if (night) horizon(k, DIR + 'far_night', { r: 2300, reps: 6, eye, y, horizon: 78 / 430, aspect: 1080 / 430, gain: o.farGain ?? 1.6, tint: '#d8e8ff', fadeTop: 0.15, near: 700, turn: 0.4 });
    else {
      ranges(k, { r: 2300, h: 170, y, depth: 400, seed: 4, mist: 0.45, gain: 1.0, hazeK: 1.4, sat: 0.75 });
      horizon(k, DIR + 'far_day', { r: 2200, reps: 6, eye, y, horizon: 92 / 430, aspect: 1080 / 430, gain: o.farGain ?? 1.25, fadeTop: 0.24, near: 700, turn: 0.4, order: -4 });
    }
  } else ranges(k, { r: 1900, h: 300, y, night, seed: 4, depth: 700, mist: 0.4 });
}
