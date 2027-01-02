// Blender-made props, creatures and vehicles. One material reads per-vertex finish.
import * as THREE from './three.js';
import { loadPack } from './assets.js';
import { patch, shared } from './mats.js';

import { GROUPS, FINISH, TRAIT } from './modelindex.js';
import { tier } from './relief.js';
import { tDetail } from './detail.js';
export { GROUPS };
const GROUP_OF = {}; for (const g in GROUPS) for (const n of GROUPS[g].split(' ')) GROUP_OF[n] = g;
export const MODELS = {};
const jobs = {};
export const hasModel = n => !!GROUP_OF[n];

// Tiles per metre for each detail layer.
const DENSITY = [1, 0.9, 1.6, 0.7, 3.5, 2.2, 1.1, 1.2, 0.6];
// Relief depth of each layer, as a share of its tile.
const DEPTH = [0, 0.004, 0, 0.04, 0.012, 0.008, 0, 0.015, 0.02];
const KEPT = new Set('car carlo limo van heli violin bow cello'.split(' '));
const srgb = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

function build(pk) {
  const mats = pk.meta.mats.map(([r, g, b, ro, me, em, pa]) => [srgb(r), srgb(g), srgb(b), ro, me, em, pa]);
  for (const [name, M] of Object.entries(pk.meta.models)) {
    const def = { name, lo: M.lo, hi: M.hi, marks: M.marks, parts: {}, size: M.hi.map((h, i) => h - M.lo[i]) };
    const all = { p: [], n: [], c: [], s: [], f: [], i: [], k: 0 };
    // giants keep a visible grain
    const fit = Math.min(1, 6 / Math.max(...def.size, 1));
    for (const [pn, P] of Object.entries(M.parts)) {
      const n = P.nv, q = pk.u16(P.p), N = pk.i8(P.n), mi = pk.u8(P.m), ao = pk.u8(P.o);
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), c = new Float32Array(n * 4), s = new Float32Array(n * 4), f = new Float32Array(n * 4);
      for (let k = 0; k < 3; k++) {
        let a = 0; const sc = (M.hi[k] - M.lo[k]) / 65535;
        for (let i = 0; i < n; i++) { a = (a + q[k * n + i]) & 65535; pos[i * 3 + k] = M.lo[k] + a * sc; nor[i * 3 + k] = N[i * 3 + k] / 127; }
      }
      for (let i = 0; i < n; i++) {
        const m = mats[mi[i]];
        c.set([m[0], m[1], m[2], m[6]], i * 4); s.set([m[3], m[4], m[5], m[5] > 0.3 ? 1 : ao[i] / 255], i * 4);
        const kind = FINISH[mi[i]] || 0, tr = TRAIT[mi[i]] || 0; f[i * 4] = kind; f[i * 4 + 1] = DENSITY[kind] * fit; f[i * 4 + 2] = tr & 7; f[i * 4 + 3] = KEPT.has(name) ? 0 : tr >> 3;
      }
      const idx = (n < 65536 ? pk.u16(P.i) : pk.u32(P.i)).slice();
      all.p.push(pos); all.n.push(nor); all.c.push(c); all.s.push(s); all.f.push(f); all.i.push([idx, all.k]); all.k += n;
      const local = pos.slice(); for (let i = 0; i < n * 3; i++) local[i] -= P.piv[i % 3];
      def.parts[pn] = { piv: P.piv, g: geometry(local, nor, c, s, f, idx) };
    }
    const cat = (arr, w) => { const o = new Float32Array(all.k * w); let k = 0; for (const a of arr) { o.set(a, k); k += a.length; } return o; };
    const I = new Uint32Array(all.i.reduce((t, [a]) => t + a.length, 0)); let k = 0;
    for (const [a, o] of all.i) for (let i = 0; i < a.length; i++) I[k++] = a[i] + o;
    def.g = geometry(cat(all.p, 3), cat(all.n, 3), cat(all.c, 4), cat(all.s, 4), cat(all.f, 4), I);
    MODELS[name] = def;
  }
}
function geometry(p, n, c, s, f, i) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('aCol', new THREE.BufferAttribute(c, 4)); g.setAttribute('aSurf', new THREE.BufferAttribute(s, 4)); g.setAttribute('aFin', new THREE.BufferAttribute(f, 4));
  g.setIndex(new THREE.BufferAttribute(i, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.shared = true;
  return g;
}
export function loadModels(names) {
  const gs = new Set(); for (const n of names) { const g = GROUPS[n] ? n : GROUP_OF[n]; if (g) gs.add(g); }
  return Promise.all([...gs].map(g => jobs[g] ||= loadPack(`models/${g}.bin`, false).then(build).catch(e => { delete jobs[g]; throw e; })));
}

// Box-projected detail. Leaves the bend of the normal, in view space, in detN.
const DETAIL = `uniform highp sampler2DArray tDetail; uniform sampler2D tWear; varying vec4 vFin; varying vec3 vON; varying vec3 vTX; varying vec3 vTY; vec3 detN; float detH = 1.0;
const float DEPTH[9] = float[9](${DEPTH.map(d => d.toFixed(3)).join(', ')});
// March the dominant projection of a prop's relief. Returns the shifted object-space point.
vec3 carve(vec3 o, vec3 n, vec2 fin, vec3 V, float dist, float curv, int steps, float range) {
  int K = int(fin.x + 0.5); if (steps < 8 && K != 3 && K != 8) return o;
  float D = DEPTH[K] / fin.y * (1.0 - smoothstep(range * 0.6, range, dist * max(fin.y, 0.05)));
  float c = dot(n, V);
  if (D <= 0.0 || c < 0.03 || uPom.y <= 0.0) return o;
  vec3 w = abs(n); float L = float(K) + 7.0;
  // tangent axes of the dominant projection
  vec3 A = w.x > w.y && w.x > w.z ? vec3(0, 0, 1) : vec3(1, 0, 0), B = w.y >= w.x && w.y >= w.z ? vec3(0, 0, 1) : vec3(0, -1, 0);
  float k = curv * (1.0 - c * c) * 0.5 + 1e-5, disc = c * c - 4.0 * k * D, S; bool exits = disc < 0.0;
  S = exits ? c / k : (c - sqrt(disc)) / (2.0 * k);
  if (S > D * 6.0) { S = D * 6.0; exits = false; }
  vec3 lat = -(V - n * c) * S;
  vec2 p0 = vec2(dot(o, A), dot(o, B)) * fin.y, dp = vec2(dot(lat, A), dot(lat, B)) * fin.y;
  float lod = clamp(log2(dist * fin.y * 0.6), 0.0, 6.0);
  float a = c * S / D, b = k * S * S / D, t = 0.0, tp = 0.0, gp = 1.0 - textureLod(tDetail, vec3(p0, L), lod).r, g = gp; bool hit = gp < 0.01;
  if (!hit) for (int i = 1; i <= 16; i++) {
    if (i > steps) break;
    t = float(i) / float(steps); g = 1.0 - textureLod(tDetail, vec3(p0 + dp * t, L), lod).r - (a * t - b * t * t);
    if (g <= 0.0) { hit = true; t = mix(tp, t, clamp(gp / max(gp - g, 1e-5), 0.0, 1.0)); break; }
    tp = t; gp = g;
  }
  if (exits && !hit) { if (K == 3 || K == 8) discard; t = 0.5; }
  detH = textureLod(tDetail, vec3(p0 + dp * t, L), lod).r;
  return o + lat * t;
}
vec4 detail(vec3 o, vec3 n, vec2 fin, vec3 dx, vec3 dy) {
  vec3 p = o * fin.y, w = abs(n); w *= w; w *= w; w /= w.x + w.y + w.z + 1e-5;
  detN = vec3(0.0);
  if (fin.x < 0.5) return vec4(0.5);
  float L = floor(fin.x + 0.5) - 1.0; vec4 acc = vec4(0.0); vec3 off = vec3(0.0); float sum = 0.0;
  if (w.x > 0.05) { vec4 t = textureGrad(tDetail, vec3(p.z, -p.y, L), vec2(dx.z, -dx.y), vec2(dy.z, -dy.y)); vec2 q = t.xy * 2.0 - 1.0; acc += t * w.x; off += vec3(0.0, q.y, q.x) * w.x; sum += w.x; }
  if (w.y > 0.05) { vec4 t = textureGrad(tDetail, vec3(p.x, p.z, L), dx.xz, dy.xz); vec2 q = t.xy * 2.0 - 1.0; acc += t * w.y; off += vec3(q.x, 0.0, -q.y) * w.y; sum += w.y; }
  if (w.z > 0.05) { vec4 t = textureGrad(tDetail, vec3(p.x, -p.y, L), vec2(dx.x, -dx.y), vec2(dy.x, -dy.y)); vec2 q = t.xy * 2.0 - 1.0; acc += t * w.z; off += vec3(q.x, q.y, 0.0) * w.z; sum += w.z; }
  vec3 X = normalize(vTX), Y = normalize(vTY);
  detN = mat3(X, Y, cross(X, Y)) * off * 0.8;
  return acc / max(sum, 1e-4);
}
`;

function modelMat(inst, u) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 });
  const o = {
    key: inst ? 'i' : 's', u: { ...u, tDetail }, tiered: true, sss: true,
    vpars: 'attribute vec4 aFin; varying vec4 vFin; varying vec3 vON; varying vec3 vTX; varying vec3 vTY; attribute vec4 aCol; attribute vec4 aSurf; varying vec4 vC; varying vec4 vS; varying vec3 vO;\n' + (inst ? 'attribute vec4 aPaint; varying vec4 vPaint;\n' : ''),
    vmain: 'vC = aCol; vS = aSurf; vO = position; vFin = aFin; vON = normal;\nmat3 fm = normalMatrix;\n#ifdef USE_INSTANCING\nfm = fm * mat3(instanceMatrix);\n#endif\nfloat fs = length(modelMatrix[0].xyz);\n#ifdef USE_INSTANCING\nfs *= length(instanceMatrix[0].xyz);\n#endif\nvTX = normalize(fm[0]) * fs; vTY = fm[1];\n' + (inst ? 'vPaint = aPaint;' : ''),
    fpars: DETAIL + 'varying vec4 vC; varying vec4 vS; varying vec3 vO; uniform vec4 uGlow;' + (inst ? 'varying vec4 vPaint;\n#define PAINT vPaint\n' : 'uniform vec4 uPaint;\n#define PAINT uPaint\n'),
  };
  Object.defineProperty(o, 'frag', { get: () => modelFrag() });
  return patch(m, 'model', o);
}
function modelFrag() {
  const T = tier(), deep = T.steps >= 12 && tDetail.deep;
  return [
    ['#include <color_fragment>', `vec3 base = mix(vC.rgb, vC.rgb * PAINT.rgb, min(vC.a, 1.0));
        float hide = step(1.5, vC.a), hideH = 0.0;
        if (hide > 0.0) {
          vec2 q = vO.xy * 5.0 + vO.z * 3.1; vec3 n1 = texture2D(tNoise, q).rgb, n2 = texture2D(tNoise, q.yx * 3.3 + n1.rg * 0.3).rgb;
          float vein = 1.0 - smoothstep(0.0, 0.035, abs(n1.r - 0.5));
          hideH = n2.g * 0.6 + vein * 0.5;
          base *= mix(vec3(0.85, 0.8, 0.9), vec3(1.2, 1.12, 1.08), n1.g); base = mix(base, base * vec3(0.65, 0.5, 0.75), vein * 0.45);
        }
        float grime = texture2D(tNoise, vO.xz * 0.37 + vO.y * 0.21).g;
        float fine = texture2D(tNoise, vO.xy * 1.7 + vO.z * 0.9).g;
        float rough = smoothstep(0.5, 0.9, vS.x);
        vec3 on = normalize(vON), fp = vO * vFin.y, fdx = dFdx(fp), fdy = dFdy(fp), at = vO;
        ${T.wear > 1 ? `vec3 vn = normalize(vNormal), vp = -vViewPosition; float vd = length(vp);
        // curvature from how fast the normal turns across the surface
        vec3 dnx = dFdx(vn), dny = dFdy(vn), dpx = dFdx(vp), dpy = dFdy(vp);
        float curv = (dot(dnx, dpx) + dot(dny, dpy)) / max(dot(dpx, dpx) + dot(dpy, dpy), 1e-12);
        float scale = max(length(vTX), 1e-4);` : ''}
        ${deep ? `{ vec3 X = normalize(vTX), Y = normalize(vTY); vec3 V = (-vp / vd) * mat3(X, Y, cross(X, Y));
          at = carve(vO, on, vFin.xy, normalize(V), vd / scale, max(curv, 0.0) * scale, ${T.steps > 20 ? 10 : 6}, ${(T.range * 0.5).toFixed(1)}); }` : ''}
        vec4 det = detail(at, on, vFin.xy, fdx, fdy);
        float worn = 0.0, dirt = 0.0, radd = 0.0, met = vS.y;
        ${T.wear === 1 ? `radd = (fine - 0.5) * 0.15; dirt = clamp((1.0 - vS.a) * uAgeW.x * step(0.5, vFin.w), 0.0, 0.5); base *= 1.0 - dirt * 0.4;` : ''}
        ${T.wear > 1 ? `vec3 an = abs(on); vec2 wm = (an.y > an.x && an.y > an.z ? vO.xz : an.x > an.z ? vO.zy : vO.xy) * vFin.y;
          vec3 wr = texture2D(tWear, wm * 0.8).rgb, wr2 = ${T.steps > 12 ? 'texture2D(tWear, wm * 2.3 + 0.4).rgb' : 'vec3(wr.b, wr.g, wr.r)'};
        if (vS.z < 0.3) {
          float gloss = 1.0 - smoothstep(0.3, 0.8, vS.x);
          radd = (wr.r - 0.5) * 0.16 * (0.4 + gloss) + wr2.g * 0.12 * gloss;
          float age = uAgeW.x, kindW = floor(vFin.w + 0.5);
          if (kindW > 0.5) {
            // grime gathers in creases and near the floor
            dirt = clamp(((1.0 - vS.a) * 1.1 + (wr.b - 0.5) * 0.8 + (1.0 - smoothstep(0.0, 0.35, vW.y - uOccP.z)) * 0.4 - 0.6 + age * 0.5) * age * 1.3, 0.0, 0.55);
            base = mix(base, base * 0.55 + vec3(0.015, 0.013, 0.01), dirt); radd += dirt * 0.25; met *= 1.0 - dirt * 0.6;
            float dust = smoothstep(0.7, 1.0, vWN.y) * (0.4 + 0.6 * smoothstep(0.3, 0.8, wr.r)) * max(age - 0.25, 0.0) * 0.18;
            base = mix(base, vec3(0.3, 0.28, 0.25), dust); radd += dust * 0.5;
            // convex arrises wear through
            float edge = smoothstep(14.0, 50.0, curv * scale * clamp(1.2 / vFin.y, 1.0, 40.0));
            worn = clamp(edge * smoothstep(0.25, 0.6, wr2.b + age * 0.35 + (wr.r - 0.5)) * (0.45 + age), 0.0, 1.0) * smoothstep(0.3, 0.7, vS.a);
            if (kindW < 1.5) { base = mix(base, base * 1.5 + vec3(0.05, 0.04, 0.03), worn * 0.8); radd += worn * 0.1; }
            else if (kindW < 2.5) { base = mix(base, vec3(0.4, 0.4, 0.41), worn * 0.7); met = mix(met, 0.9, worn * 0.7); radd -= worn * 0.1; }
            else { base = mix(base, min(base * 1.4 + 0.06, vec3(0.9)), worn * 0.7); radd -= worn * 0.08; met = max(met, worn * 0.7); }
          }
        }` : ''}
        diffuseColor.rgb = base * (1.0 + (det.a - 0.5) * 1.1) * (0.9 + grime * 0.2) * (1.0 + (fine - 0.5) * 0.35 * rough) * mix(0.35, 1.0, vS.a) * mix(0.88, 1.03, detH);`],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vS.x + (det.b - 0.5) * 0.5 + radd + (grime - 0.5) * 0.12 * uGlow.z + (hideH - 0.3) * 0.3 * hide, 0.04, 1.0);'],
    ['#include <normal_fragment_maps>', `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float hx = dFdx(hideH), hy = dFdy(hideH);
        normal = normalize(normal + detN);
        if (hide > 0.0) {
        float det = dot(sx, r1); vec3 g = sign(det) * (hx * r1 + hy * r2); normal = normalize(abs(det) * normal - 0.0015 * g); } }
        { float sc = floor(vFin.z + 0.5); gSssN = nonPerturbedNormal;
          if (sc > 0.5) { if (sc < 1.5) { gSss = vec4(0.6, 0.25, 0.15, 0.8); gThru = 0.25; } else if (sc < 2.5) { gSss = vec4(0.4, 0.6, 0.15, 0.8); gThru = 0.8; }
            else if (sc < 3.5) { gSss = vec4(0.4, 0.38, 0.35, 0.6); gThru = 0.35; } else { gSss = vec4(0.45, 0.3, 0.18, 0.6); gThru = 0.1; } } }`],
    ['#include <metalnessmap_fragment>', 'float metalnessFactor = vS.y;\nmetalnessFactor = met;'],
    ['#include <emissivemap_fragment>', `float em = vS.z;
        if (abs(em - 0.5) < 0.01 || abs(em - 0.35) < 0.01) {
          // screens carry rows of text
          vec2 sp = vec2(vO.x + vO.z, vO.y) * vec2(60.0, 70.0); vec2 cell = floor(sp);
          float len = h21(vec2(cell.y, floor(sp.x / 24.0)));
          float on = step(0.3, fract(sp.y)) * step(fract(sp.x / 24.0), 0.3 + len * 0.7) * step(0.25, h21(cell));
          em *= 0.18 + on * 0.9; diffuseColor.rgb *= 0.1;
        }
        totalEmissiveRadiance += base * em * uGlow.x * PAINT.a + vec3(uGlow.y) * (0.4 + 0.6 * vS.a) + base * vec3(0.2, 0.12, 0.14) * hide;`],
    ['#include <aomap_fragment>', `if (uGlow.w > 0.0) { float rim = pow(1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0), 2.5); reflectedLight.indirectDiffuse += base * rim * uGlow.w + vec3(0.05, 0.05, 0.06) * rim * uGlow.w; }
        else if (uRimW.a > 0.0) {
          // a soft rim from behind and above lifts props off their background
          vec3 kv = mat3(viewMatrix) * uKey; float fr = pow(1.0 - clamp(dot(nonPerturbedNormal, geometryViewDir), 0.0, 1.0), 4.0);
          float side = clamp(dot(nonPerturbedNormal, kv) * 0.6 + 0.5, 0.0, 1.0) * clamp(0.6 - dot(kv, geometryViewDir) * 0.6, 0.2, 1.0);
          reflectedLight.indirectSpecular += uRimW.rgb * uRimW.a * fr * side * (0.3 + base) * (1.0 - roughnessFactor * 0.5);
        }
        reflectedLight.indirectDiffuse *= vS.a; reflectedLight.indirectSpecular *= mix(0.3, 1.0, vS.a); reflectedLight.directDiffuse *= mix(0.6, 1.0, vS.a);
        #include <aomap_fragment>`],
  ];
}
export const GLOW = { value: new THREE.Vector4(2.2, 0, 1, 0) };

// A movable instance with separate parts. paint tints paintable surfaces.
export function model(name, paint = 0x808080, { shadow = true, own = false } = {}) {
  const def = MODELS[name]; if (!def) throw new Error('model not loaded: ' + name);
  const c = new THREE.Color(paint);
  const make = () => modelMat(false, { uPaint: { value: new THREE.Vector4(c.r, c.g, c.b, 1) }, uGlow: own ? { value: GLOW.value.clone() } : GLOW });
  const mat = own ? make() : shared('model' + c.getHex(), make);
  const root = new THREE.Group(); root.userData.def = def; root.userData.parts = {}; root.userData.mat = mat;
  for (const [pn, P] of Object.entries(def.parts)) {
    const mesh = new THREE.Mesh(P.g, mat); mesh.position.set(...P.piv); mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.name = pn;
    root.add(mesh); root.userData.parts[pn] = mesh;
  }
  return root;
}

// Many copies of one model.
export class Fleet {
  constructor(name, max, { shadow = true } = {}) {
    const def = this.def = MODELS[name]; if (!def) throw new Error('model not loaded: ' + name);
    const g = new THREE.BufferGeometry(); g.index = def.g.index; g.boundingSphere = def.g.boundingSphere;
    for (const k in def.g.attributes) g.setAttribute(k, def.g.attributes[k]);
    this.paint = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); g.setAttribute('aPaint', this.paint);
    this.mesh = new THREE.InstancedMesh(g, shared('fleet', () => modelMat(true, { uGlow: GLOW })), max);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.max = max; this.n = 0; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.c = new THREE.Color();
  }
  begin() { this.n = 0; }
  add(x, y, z, ry = 0, color = 0x808080, s = 1, rx = 0, rz = 0, brake = 1) {
    if (this.n >= this.max) return;
    this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ')), this.s.setScalar(s));
    this.mesh.setMatrixAt(this.n, this.m);
    const c = color.isColor ? color : this.c.set(color);
    this.paint.setXYZW(this.n++, c.r, c.g, c.b, brake);
  }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.paint.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
