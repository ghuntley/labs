// Blender-made props, creatures and vehicles. One material reads per-vertex finish.
import * as THREE from './three.js';
import { loadPack } from './assets.js';
import { patch, shared } from './mats.js';

import { GROUPS, FINISH, TRAIT, LOOKS } from './modelindex.js';
import { tier, LOOK } from './relief.js';
import { tDetail, tAtlas, tAtlasN, LAYERS } from './detail.js';
export { GROUPS };
const GROUP_OF = {}; for (const g in GROUPS) for (const n of GROUPS[g].split(' ')) GROUP_OF[n] = g;
export const MODELS = {};
const jobs = {};
export const hasModel = n => !!GROUP_OF[n];

// Per detail layer, in the order of detail.py.
//                    -  wood metal stone cloth hide paint rust conc timber bark straw cast fold broc hull sheet wick end
const DENSITY = [1, 1.1, 1.6, 0.7, 5, 2.6, 1.1, 1.2, 0.6, 1.1, 0.9, 1.1, 1.4, 1.3, 2.2, 0.6, 0.5, 3, 1]; // tiles per metre
const DEPTH = [0, 0.002, 0, 0.04, 0.003, 0.004, 0, 0.015, 0.02, 0.008, 0.04, 0.025, 0.004, 0.01, 0.003, 0, 0, 0.02, 0]; // relief as a share of a tile
const BUMP = [0, 0.6, 0.8, 0.8, 0.6, 0.8, 0.35, 0.8, 0.8, 0.8, 1, 1, 0.7, 0.5, 0.7, 0.8, 0.8, 1, 0.6];
const GRAINY = new Set([1, 2, 9, 10, 11, 13, 15]);
const KEPT = new Set('limo heli violin bow cello'.split(' '));
const srgb = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// Finds the separate pieces of a mesh, joining vertices that share a place and a finish.
function islands(pos, q, mi, idx, n) {
  const up = new Int32Array(n), seen = new Map(), acc = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    up[i] = i;
    for (let k = 0; k < 3; k++) acc[k] = (acc[k] + q[k * n + i]) & 65535;
    const key = ((acc[0] >> 3) * 8192 + (acc[1] >> 3)) * 8192 + (acc[2] >> 3) + mi[i] * 0.00390625 * 0.5;
    const j = seen.get(key); if (j === undefined) seen.set(key, i); else up[i] = j;
  }
  const find = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let t = 0; t < idx.length; t += 3) { const a = find(idx[t]); up[find(idx[t + 1])] = a; up[find(idx[t + 2])] = a; }
  const id = new Int32Array(n), box = new Map();
  for (let i = 0; i < n; i++) {
    const r = id[i] = find(i); let b = box.get(r);
    if (!b) box.set(r, b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    for (let k = 0; k < 3; k++) { const v = pos[i * 3 + k]; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; }
  }
  return { id, box };
}

function build(pk) {
  const mats = pk.meta.mats.map(([r, g, b, ro, me, em, pa]) => [srgb(r), srgb(g), srgb(b), ro, me, em, pa]);
  for (const [name, M] of Object.entries(pk.meta.models)) {
    const def = { name, lo: M.lo, hi: M.hi, marks: M.marks, parts: {}, size: M.hi.map((h, i) => h - M.lo[i]) };
    const all = { p: [], n: [], c: [], s: [], f: [], x: [], i: [], late: [], k: 0 };
    // giants keep a visible grain
    const fit = (M.grain || 1) * Math.min(1, 6 / Math.max(...def.size, 1));
    let salt = 0;
    for (const [pn, P] of Object.entries(M.parts)) {
      const n = P.nv, q = pk.u16(P.p), N = pk.i8(P.n), mi = pk.u8(P.m), ao = pk.u8(P.o);
      const W = P.w && pk.u8(P.w), UV = P.uv && pk.u16(P.uv), UM = P.um && pk.u8(P.um), TN = P.t && pk.u8(P.t);
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), c = new Float32Array(n * 4), s = new Float32Array(n * 4), f = new Float32Array(n * 4), x = new Float32Array(n * 3);
      for (let k = 0; k < 3; k++) {
        let a = 0; const sc = (M.hi[k] - M.lo[k]) / 65535;
        for (let i = 0; i < n; i++) { a = (a + q[k * n + i]) & 65535; pos[i * 3 + k] = M.lo[k] + a * sc; nor[i * 3 + k] = N[i * 3 + k] / 127; }
      }
      const idx = (n < 65536 ? pk.u16(P.i) : pk.u32(P.i)).slice();
      let grainy = false; for (let i = 0; i < n && !grainy; i++) grainy = GRAINY.has(FINISH[mi[i]]);
      const isl = grainy ? islands(pos, q, mi, idx, n) : null;
      for (let i = 0; i < n; i++) {
        const m = mats[mi[i]], o = i * 4, mode = UM ? UM[i] : 0;
        c[o] = m[0]; c[o + 1] = m[1]; c[o + 2] = m[2]; c[o + 3] = m[6];
        if (TN) for (let k = 0; k < 3; k++) c[o + k] *= TN[i * 3 + k] / 127;
        s[o] = m[3]; s[o + 1] = m[4]; s[o + 2] = mode === 3 ? Math.max(m[5], 0.6) : mode && m[5] > 0.3 ? 0 : m[5]; s[o + 3] = s[o + 2] > 0.3 ? 1 : ao[i] / 255;
        const kind = FINISH[mi[i]] || 0, tr = TRAIT[mi[i]] || 0;
        let axis = 0, seed = 0;
        if (isl && GRAINY.has(kind)) {
          const r = isl.id[i], b = isl.box.get(r), e = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
          axis = W && W[i] & 3 ? (W[i] & 3) - 1 : e[0] >= e[1] && e[0] >= e[2] ? 0 : e[1] >= e[2] ? 1 : 2;
          if (kind === 15) axis = 0;
          // boards differ from one another; a hull or a haystack stays of one piece
          if (kind !== 15 && kind !== 11 && kind !== 10 && kind !== 13 && kind !== 2) seed = 1 + Math.floor(hash(r + salt) * 60);
        }
        f[o] = kind + 32 * axis + 128 * mode; f[o + 1] = DENSITY[kind] * fit; f[o + 2] = (tr & 7) + 8 * (LOOKS[mi[i]] || 0); f[o + 3] = (KEPT.has(name) ? 0 : tr >> 3) + 8 * seed;
        if (mode) { x[i * 3] = UV[i * 2] / 65535; x[i * 3 + 1] = UV[i * 2 + 1] / 65535; }
        if (W) x[i * 3 + 2] = (W[i] >> 2) / 63;
      }
      salt += n;
      all.p.push(pos); all.n.push(nor); all.c.push(c); all.s.push(s); all.f.push(f); all.x.push(x);
      const cut = P.lo ?? idx.length; all.i.push([idx.subarray(0, cut), all.k]); if (cut < idx.length) all.late.push([idx.subarray(cut), all.k]); all.k += n;
      const local = pos.slice(); for (let i = 0; i < n * 3; i++) local[i] -= P.piv[i % 3];
      def.parts[pn] = { piv: P.piv, g: geometry(local, nor, c, s, f, x, idx, cut) };
    }
    const cat = (arr, w) => { const o = new Float32Array(all.k * w); let k = 0; for (const a of arr) { o.set(a, k); k += a.length; } return o; };
    const count = l => l.reduce((t, [a]) => t + a.length, 0);
    const I = new Uint32Array(count(all.i) + count(all.late)); let k = 0;
    for (const [a, o] of [...all.i, ...all.late]) for (let i = 0; i < a.length; i++) I[k++] = a[i] + o;
    def.g = geometry(cat(all.p, 3), cat(all.n, 3), cat(all.c, 4), cat(all.s, 4), cat(all.f, 4), cat(all.x, 3), I, count(all.i));
    MODELS[name] = def;
  }
}
function geometry(p, n, c, s, f, x, i, keep) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('aCol', new THREE.BufferAttribute(c, 4)); g.setAttribute('aSurf', new THREE.BufferAttribute(s, 4)); g.setAttribute('aFin', new THREE.BufferAttribute(f, 4));
  g.setAttribute('aAux', new THREE.BufferAttribute(x, 3));
  g.setIndex(new THREE.BufferAttribute(i, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.shared = true; g.userData.keep = keep;
  return g;
}
// The cheapest settings leave out small fittings.
const reach = g => (LOOK.tier <= 1 && g.userData.keep < g.index.count ? g.userData.keep : Infinity);
export function loadModels(names) {
  const gs = new Set(); for (const n of names) { const g = GROUPS[n] ? n : GROUP_OF[n]; if (g) gs.add(g); }
  return Promise.all([...gs].map(g => jobs[g] ||= loadPack(`models/${g}.bin`, false).then(build).catch(e => { delete jobs[g]; throw e; })));
}

const arr = (name, a) => `const float ${name}[${a.length}] = float[${a.length}](${a.map(d => d.toFixed(3)).join(', ')});`;
// Box-projected detail in a frame whose x runs along the grain. Leaves the bend of the normal, in that frame, in detN.
const DETAIL = `uniform highp sampler2DArray tDetail; uniform sampler2D tWear, tAtlas, tAtlasN; varying vec4 vFin; varying vec3 vON; varying vec3 vTX; varying vec3 vTY; varying vec4 vAux; vec3 detN; float detH = 1.0;
${arr('DEPTH', DEPTH)}
${arr('BUMP', BUMP)}
vec4 gSheen = vec4(0.0); vec2 gCoat = vec2(0.0); vec3 gCoatN = vec3(0.0, 0.0, 1.0); vec3 gCoatL = vec3(0.0);
float charlie(float r, float nh) { float a = 1.0 / (r * r); return (2.0 + a) * pow(max(1.0 - nh * nh, 0.0078), a * 0.5) / 6.2832; }
// March the dominant projection of a prop's relief. Returns the shifted point.
vec3 carve(vec3 o, vec3 n, int K, float dens, vec3 V, float dist, float curv, int steps, float range) {
  bool clips = K == 3 || K == 8 || K == 10 || K == 11;
  if (steps < 8 && !clips) return o;
  float D = DEPTH[K] / dens * (1.0 - smoothstep(range * 0.6, range, dist * max(dens, 0.05)));
  float c = dot(n, V);
  if (D <= 0.0 || c < 0.03 || uPom.y <= 0.0) return o;
  vec3 w = abs(n); float L = float(K - 1 + ${LAYERS});
  vec3 A = w.x > w.y && w.x > w.z ? vec3(0, 0, 1) : vec3(1, 0, 0), B = w.y >= w.x && w.y >= w.z ? vec3(0, 0, 1) : vec3(0, -1, 0);
  float k = curv * (1.0 - c * c) * 0.5 + 1e-5, disc = c * c - 4.0 * k * D, S; bool exits = disc < 0.0;
  S = exits ? c / k : (c - sqrt(disc)) / (2.0 * k);
  if (S > D * 6.0) { S = D * 6.0; exits = false; }
  vec3 lat = -(V - n * c) * S;
  vec2 p0 = vec2(dot(o, A), dot(o, B)) * dens, dp = vec2(dot(lat, A), dot(lat, B)) * dens;
  float lod = clamp(log2(dist * dens * 0.6), 0.0, 6.0);
  float a = c * S / D, b = k * S * S / D, t = 0.0, tp = 0.0, gp = 1.0 - textureLod(tDetail, vec3(p0, L), lod).r, g = gp; bool hit = gp < 0.01;
  if (!hit) for (int i = 1; i <= 16; i++) {
    if (i > steps) break;
    t = float(i) / float(steps); g = 1.0 - textureLod(tDetail, vec3(p0 + dp * t, L), lod).r - (a * t - b * t * t);
    if (g <= 0.0) { hit = true; t = mix(tp, t, clamp(gp / max(gp - g, 1e-5), 0.0, 1.0)); break; }
    tp = t; gp = g;
  }
  if (exits && !hit) { if (clips) discard; t = 0.5; }
  detH = textureLod(tDetail, vec3(p0 + dp * t, L), lod).r;
  return o + lat * t;
}
vec4 detail(vec3 o, vec3 n, int K, float dens, vec3 dx, vec3 dy) {
  vec3 p = o * dens, w = abs(n); w *= w; w *= w; w /= w.x + w.y + w.z + 1e-5;
  detN = vec3(0.0);
  if (K == 0) return vec4(0.5);
  float L = float(K - 1); vec4 acc = vec4(0.0); vec3 off = vec3(0.0); float sum = 0.0;
  if (w.x > 0.05) { vec4 t = textureGrad(tDetail, vec3(p.z, -p.y, L), vec2(dx.z, -dx.y), vec2(dy.z, -dy.y)); vec2 q = t.xy * 2.0 - 1.0; acc += t * w.x; off += vec3(0.0, q.y, q.x) * w.x; sum += w.x; }
  if (w.y > 0.05) { vec4 t = textureGrad(tDetail, vec3(p.x, p.z, L), dx.xz, dy.xz); vec2 q = t.xy * 2.0 - 1.0; acc += t * w.y; off += vec3(q.x, 0.0, -q.y) * w.y; sum += w.y; }
  if (w.z > 0.05) { vec4 t = textureGrad(tDetail, vec3(p.x, -p.y, L), vec2(dx.x, -dx.y), vec2(dy.x, -dy.y)); vec2 q = t.xy * 2.0 - 1.0; acc += t * w.z; off += vec3(q.x, q.y, 0.0) * w.z; sum += w.z; }
  detN = off * BUMP[K];
  return acc / max(sum, 1e-4);
}
`;

const DIRECT = `
	if ( gSheen.a > 0.0 ) {
		vec3 sh = normalize( directLight.direction + geometryViewDir );
		float sv = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.directSpecular += irradiance * gSheen.rgb * charlie( gSheen.a, saturate( dot( geometryNormal, sh ) ) ) * saturate( 1.0 / ( 4.0 * ( dotNL + sv - dotNL * sv ) + 1e-3 ) );
	}
	if ( gCoat.x > 0.0 ) {
		vec3 ch = normalize( directLight.direction + geometryViewDir );
		float cl = saturate( dot( gCoatN, directLight.direction ) ), ca = gCoat.y * gCoat.y;
		vec3 cf = F_Schlick( vec3( 0.04 ), 1.0, saturate( dot( geometryViewDir, ch ) ) );
		gCoatL += directLight.color * cl * cf * V_GGX_SmithCorrelated( ca, cl, saturate( dot( gCoatN, geometryViewDir ) ) ) * D_GGX( ca, saturate( dot( gCoatN, ch ) ) );
	}`;
const DIFFUSE = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';

function modelMat(inst, u) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 });
  const o = {
    key: inst ? 'i' : 's', u: { ...u, tDetail, tAtlas, tAtlasN }, tiered: true, sss: true,
    vpars: 'attribute vec4 aFin; attribute vec3 aAux; varying vec4 vFin; varying vec3 vON; varying vec3 vTX; varying vec3 vTY; varying vec4 vAux; attribute vec4 aCol; attribute vec4 aSurf; varying vec4 vC; varying vec4 vS; varying vec3 vO;\n' + (inst ? 'attribute vec4 aPaint; varying vec4 vPaint;\n' : ''),
    vmain: 'vC = aCol; vS = aSurf; vO = position; vFin = aFin; vON = normal; vAux = vec4(aAux, 0.0);\nmat3 fm = normalMatrix;\n#ifdef USE_INSTANCING\nfm = fm * mat3(instanceMatrix);\nvAux.w = fract(sin(dot(floor(instanceMatrix[3].xz * 4.0), vec2(12.9898, 78.233))) * 437.5453);\n#endif\nfloat fs = length(modelMatrix[0].xyz);\n#ifdef USE_INSTANCING\nfs *= length(instanceMatrix[0].xyz);\n#endif\nvTX = normalize(fm[0]) * fs; vTY = fm[1];\n' + (inst ? 'vPaint = aPaint;' : ''),
    fpars: DETAIL + 'varying vec4 vC; varying vec4 vS; varying vec3 vO; uniform vec4 uGlow;' + (inst ? 'varying vec4 vPaint;\n#define PAINT vPaint\n' : 'uniform vec4 uPaint;\n#define PAINT uPaint\n'),
  };
  Object.defineProperty(o, 'frag', { get: () => modelFrag() });
  return patch(m, 'model', o);
}
function modelFrag() {
  const T = tier(), deep = T.steps >= 12 && tDetail.deep, rich = T.wear > 0;
  return [
    ['#include <color_fragment>', `vec3 base = mix(vC.rgb, vC.rgb * PAINT.rgb, min(vC.a, 1.0));
        float hide = step(1.5, vC.a), hideH = 0.0;
        if (hide > 0.0) {
          vec2 q = vO.xy * 5.0 + vO.z * 3.1; vec3 n1 = texture2D(tNoise, q).rgb, n2 = texture2D(tNoise, q.yx * 3.3 + n1.rg * 0.3).rgb;
          float vein = 1.0 - smoothstep(0.0, 0.035, abs(n1.r - 0.5));
          hideH = n2.g * 0.6 + vein * 0.5;
          base *= mix(vec3(0.85, 0.8, 0.9), vec3(1.2, 1.12, 1.08), n1.g); base = mix(base, base * vec3(0.65, 0.5, 0.75), vein * 0.45);
        }
        float code = floor(vFin.x + 0.5); int mode = int(code / 128.0); code -= float(mode) * 128.0; int axis = int(code / 32.0); int K = int(code - float(axis) * 32.0);
        float code2 = floor(vFin.z + 0.5); int look = int(code2 / 8.0); float sc = code2 - float(look) * 8.0;
        float code3 = floor(vFin.w + 0.5), seed = floor(code3 / 8.0), kindW = code3 - seed * 8.0;
        float dens = vFin.y, vary = vAux.w;
        float grime = texture2D(tNoise, vO.xz * 0.37 + vO.y * 0.21 + vary).g;
        float fine = texture2D(tNoise, vO.xy * 1.7 + vO.z * 0.9).g;
        float rough = smoothstep(0.5, 0.9, vS.x);
        vec3 on = normalize(vON);
        // G turns object space so that x runs with the grain
        mat3 G = axis == 1 ? mat3(0, 1, 0, 1, 0, 0, 0, 0, 1) : axis == 2 ? mat3(0, 0, 1, 0, 1, 0, 1, 0, 0) : mat3(1.0);
        vec3 shift = (K == 15 || K == 16 || K == 18) ? vec3(0.0) : vec3(seed * 0.371 + vary * 3.1, seed * 0.713 + vary * 1.7, seed * 0.137 + vary * 2.3) / max(dens, 0.05);
        vec3 go = G * vO + shift, gn = G * on;
        vec3 fp = go * dens, fdx = dFdx(fp), fdy = dFdy(fp), at = go;
        vec3 X = normalize(vTX), Y = normalize(vTY); mat3 toView = mat3(X, Y, cross(X, Y));
        vec2 adx = dFdx(vAux.xy), ady = dFdy(vAux.xy);
        vec3 vn = normalize(vNormal), vp = -vViewPosition; float vd = length(vp);
        vec3 dpx = dFdx(vp), dpy = dFdy(vp);
        ${T.wear > 1 ? `// curvature from how fast the normal turns across the surface
        vec3 dnx = dFdx(vn), dny = dFdy(vn);
        float curv = (dot(dnx, dpx) + dot(dny, dpy)) / max(dot(dpx, dpx) + dot(dpy, dpy), 1e-12);
        float scale = max(length(vTX), 1e-4);` : ''}
        ${deep ? `if (mode == 0) { vec3 V = (-vp / vd) * toView;
          at = carve(go, gn, K, dens, G * normalize(V), vd / scale, max(curv, 0.0) * scale, ${T.steps > 20 ? 10 : 6}, ${(T.range * 0.5).toFixed(1)}); }` : ''}
        vec4 det = detail(at, gn, mode > 1 ? 0 : K, dens, fdx, fdy);
        if (look == 12) { det = mix(vec4(0.5), det, 0.45); detN *= 0.4; }
        vec3 bend = toView * (detN * G);
        ${rich ? `if (look == 1 || look == 5 || look == 9) {
          // broad creases over the fine weave
          float cd = dens * (look == 5 ? 0.45 : look == 9 ? 0.5 : 0.26);
          vec4 cr = detail(go, gn, 13, cd, fdx * (cd / dens), fdy * (cd / dens));
          bend += toView * (detN * G) * (look == 5 ? 0.7 : 0.5); det.a += (cr.a - 0.5) * 0.6; det.b += (cr.b - 0.5) * 0.6;
        }` : ''}
        float worn = 0.0, dirt = 0.0, radd = 0.0, met = vS.y, rbase = vS.x;
        vec3 tileC = vec3(0.0);
        if (mode > 0) {
          tileC = textureGrad(tAtlas, vAux.xy, adx, ady).rgb; vec3 tn = textureGrad(tAtlasN, vAux.xy, adx, ady).rgb;
          if (mode == 1) base *= tileC * 4.6;
          else {
            base = tileC * vC.rgb; rbase = tn.b;
            if (mode == 2) met = 0.0; else if (mode == 5) met = 0.9;
            else if (mode == 4) met = smoothstep(0.08, 0.3, tileC.g - tileC.b) * smoothstep(0.25, 0.5, tileC.g / max(tileC.r, 0.01)) * 0.85;
          }
          // tangent frame from screen derivatives
          vec3 r1 = cross(dpy, vn), r2 = cross(vn, dpx);
          vec3 tt = r1 * adx.x + r2 * ady.x, bb = r1 * adx.y + r2 * ady.y;
          float inv = inversesqrt(max(max(dot(tt, tt), dot(bb, bb)), 1e-20));
          vec2 q = tn.xy * 2.0 - 1.0;
          bend = bend * 0.5 + (tt * q.x - bb * q.y) * inv * 1.2;
        }
        ${T.wear === 1 ? `radd = (fine - 0.5) * 0.15; dirt = clamp((1.0 - vS.a) * uAgeW.x * step(0.5, kindW), 0.0, 0.5); base *= 1.0 - dirt * 0.4;` : ''}
        ${T.wear > 1 ? `vec3 an = abs(on); vec2 wm = (an.y > an.x && an.y > an.z ? vO.xz : an.x > an.z ? vO.zy : vO.xy) * min(dens, 2.0) + vary;
          vec3 wr = texture2D(tWear, wm * 0.8).rgb, wr2 = ${T.steps > 12 ? 'texture2D(tWear, wm * 2.3 + 0.4).rgb' : 'vec3(wr.b, wr.g, wr.r)'};
        if (vS.z < 0.3) {
          float gloss = 1.0 - smoothstep(0.3, 0.8, rbase);
          radd = ((wr.r - 0.5) * 0.16 * (0.4 + gloss) + wr2.g * 0.12 * gloss) * (look == 7 ? 0.6 : look == 10 || look == 11 ? 0.3 : 1.0);
          float age = uAgeW.x;
          // convex arrises and handled places wear through
          float edge = max(smoothstep(14.0, 50.0, curv * scale * clamp(1.2 / dens, 1.0, 40.0)), vAux.z);
          float rub = clamp(edge * smoothstep(0.25, 0.6, wr2.b + age * 0.35 + (wr.r - 0.5) + 0.15) * (0.55 + age), 0.0, 1.0) * smoothstep(0.3, 0.7, vS.a);
          if (kindW > 0.5 && mode < 2) {
            // grime gathers in creases and near the floor
            dirt = clamp(((1.0 - vS.a) * 1.1 + (wr.b - 0.5) * 0.8 + (1.0 - smoothstep(0.0, 0.35, vW.y - uOccP.z)) * 0.4 - 0.6 + age * 0.5) * age * 1.3, 0.0, 0.55);
            base = mix(base, base * 0.55 + vec3(0.015, 0.013, 0.01), dirt); radd += dirt * 0.25; met *= 1.0 - dirt * 0.6;
            float dust = smoothstep(0.7, 1.0, vWN.y) * (0.4 + 0.6 * smoothstep(0.3, 0.8, wr.r)) * max(age - 0.25, 0.0) * (look == 3 || look == 4 ? 0.08 : 0.18);
            base = mix(base, vec3(0.3, 0.28, 0.25), dust); radd += dust * 0.5;
            worn = rub;
            if (kindW < 1.5) {
              vec3 bare = look == 3 ? vec3(0.16, 0.09, 0.045) : look == 5 ? base * 1.5 + vec3(0.03, 0.02, 0.012) : base * 1.45 + vec3(0.04, 0.03, 0.02);
              base = mix(base, bare, worn * (look == 3 ? 0.45 : 0.75)); radd += worn * (look == 5 ? -0.12 : 0.12);
            }
            else if (kindW < 2.5) { base = mix(base, vec3(0.36, 0.36, 0.37), worn * 0.65); met = mix(met, 0.9, worn * 0.65); radd -= worn * 0.1; }
            else { base = mix(base, min(base * 1.4 + 0.06, vec3(0.9)), worn * 0.7); radd -= worn * 0.08; met = max(met, worn * 0.7); }
          }
          if (look == 1 || look == 2 || look == 9 || look == 12) {
            // rubbed cloth pales and flattens
            worn = clamp(vAux.z * (0.5 + wr.r) , 0.0, 1.0) * 0.6;
            base = mix(base, mix(base, vec3(dot(base, vec3(0.33))), 0.4) * 1.3 + 0.01, worn);
          }
          if (look == 6 && mode < 2) {
            // verdigris settles where hands do not reach
            float pat = clamp((1.0 - vS.a) * 1.4 + (wr.b - 0.5) * 1.0 + (grime - 0.5) * 1.2 - (det.a - 0.5) * 1.2 - 0.3 + age * 0.3 - worn, 0.0, 0.75);
            base = mix(base, vec3(0.07, 0.15, 0.12) * (0.7 + wr2.r * 0.6), pat); met = mix(met, 0.15, pat); radd += pat * 0.35;
          }
          if (K == 15) {
            float streak = smoothstep(0.42, 0.3, det.a);
            base = mix(base, vec3(0.16, 0.07, 0.03), streak * 0.55); radd += streak * 0.2;
          }
        }` : ''}
        // each board and each copy differs a little
        float tone = 1.0 + (seed > 0.0 ? (fract(seed * 0.618) - 0.5) * 0.16 : 0.0) + (mode == 0 && vS.z < 0.3 ? (vary - 0.5) * 0.08 * step(0.001, vary) : 0.0);
        vec3 hue = vec3(1.0);
        if (K == 1 || K == 9) { float g = det.a - 0.5; hue = vec3(1.0 + g * 0.25, 1.0, 1.0 - g * 0.45); }
        float occ = mix(0.35, 1.0, vS.a);
        diffuseColor.rgb = mode == 3 ? vec3(0.01) : max(base, 0.0) * tone * hue * (1.0 + (det.a - 0.5) * 1.1) * (0.92 + grime * 0.16) * (1.0 + (fine - 0.5) * (look == 12 ? 0.08 : 0.2) * rough) * occ * mix(0.88, 1.03, detH);`],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rbase + (det.b - 0.5) * 0.5 + radd + (grime - 0.5) * 0.12 * uGlow.z + (hideH - 0.3) * 0.3 * hide, 0.04, 1.0);'],
    ['#include <normal_fragment_maps>', `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float hx = dFdx(hideH), hy = dFdy(hideH);
        normal = normalize(normal + bend);
        if (hide > 0.0) {
        float det = dot(sx, r1); vec3 g = sign(det) * (hx * r1 + hy * r2); normal = normalize(abs(det) * normal - 0.0015 * g); } }
        { gSssN = nonPerturbedNormal;
          if (sc > 0.5) { if (sc < 1.5) { gSss = vec4(0.6, 0.25, 0.15, 0.8); gThru = 0.25; } else if (sc < 2.5) { gSss = vec4(0.4, 0.6, 0.15, 0.8); gThru = 0.8; }
            else if (sc < 3.5) { gSss = vec4(0.4, 0.38, 0.35, 0.6); gThru = 0.35; } else { gSss = vec4(0.45, 0.3, 0.18, 0.6); gThru = 0.1; } } }
        ${rich ? `if (mode != 3) {
          vec3 sheenC = mix(vec3(dot(base, vec3(0.33))), base, 0.7);
          if (look == 1) gSheen = vec4(min(sheenC * 1.6 + 0.05, vec3(0.8)) * (1.0 - worn * 0.5), 0.45);
          else if (look == 12) gSheen = vec4(min(sheenC * 1.2 + 0.03, vec3(0.6)), 0.5);
          else if (look == 2) gSheen = vec4(min(base * 3.0 + 0.06, vec3(1.0)), 0.3);
          else if (look == 9) gSheen = vec4(min(base * 2.0 + 0.05, vec3(1.0)), 0.25);
          else if (look == 5) gSheen = vec4((sheenC * 0.8 + 0.02), 0.5);
          gCoatN = normalize(mix(nonPerturbedNormal, normal, 0.25));
          float keep = (1.0 - worn * 0.8) * (1.0 - dirt);
          if (look == 3) gCoat = vec2(0.8 * keep, 0.12 + radd * 0.5);
          else if (look == 4) gCoat = vec2(0.35 * keep, 0.28 + radd * 0.5);
          else if (look == 10) gCoat = vec2(1.0 * keep, 0.08 + radd * 0.4);
          else if (look == 11) gCoat = vec2(0.6, 0.08);
          else if (mode == 4) gCoat = vec2(0.5 * (1.0 - met), 0.15);
          gCoat.y = clamp(gCoat.y, 0.07, 0.6);
        }` : ''}`],
    ['#include <metalnessmap_fragment>', 'float metalnessFactor = vS.y;\nmetalnessFactor = met;'],
    ['#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        if (look == 1 || look == 2 || K == 11 || K == 4) { material.specularColor *= 0.5; material.specularColorBlended *= 0.5; material.specularF90 = 0.4; }`],
    ...(rich ? [[DIFFUSE, DIFFUSE + DIRECT]] : []),
    ['#include <emissivemap_fragment>', `float em = vS.z;
        if (mode == 3) em = 0.75;
        else if (abs(em - 0.5) < 0.01 || abs(em - 0.35) < 0.01) {
          // screens carry rows of text
          vec2 sp = vec2(vO.x + vO.z, vO.y) * vec2(60.0, 70.0); vec2 cell = floor(sp);
          float len = h21(vec2(cell.y, floor(sp.x / 24.0)));
          float on = step(0.3, fract(sp.y)) * step(fract(sp.x / 24.0), 0.3 + len * 0.7) * step(0.25, h21(cell));
          em *= 0.18 + on * 0.9; diffuseColor.rgb *= 0.1;
        }
        vec3 glowC = base;
        if (look == 8 && mode == 0) {
          // coals: dark crust over glowing cracks
          vec2 cq = vO.xz * 2.2 + vO.y * 1.3; vec3 c1 = texture2D(tNoise, cq).rgb, c2 = texture2D(tNoise, cq * 2.7 + 0.3).rgb;
          float heat = clamp(smoothstep(0.35, 0.8, c1.b) * 0.9 + (c2.g - 0.5) * 1.2 + (c1.r - 0.5), 0.0, 1.3);
          heat *= 0.85 + 0.15 * sin(uTime * 2.3 + c1.r * 20.0);
          glowC = mix(vec3(0.5, 0.04, 0.01), vec3(1.0, 0.42, 0.1), clamp(heat, 0.0, 1.0)); em *= 0.3 + heat * 1.3; diffuseColor.rgb = vec3(0.02);
        }
        totalEmissiveRadiance += glowC * em * uGlow.x * PAINT.a + vec3(uGlow.y) * (0.4 + 0.6 * vS.a) + base * vec3(0.2, 0.12, 0.14) * hide;`],
    ['#include <aomap_fragment>', `${rich ? `if (gSheen.a > 0.0) reflectedLight.indirectSpecular += irradiance * gSheen.rgb * IBLSheenBRDF(geometryNormal, geometryViewDir, gSheen.a) * RECIPROCAL_PI * 1.6;
        if (gCoat.x > 0.0) {
          #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          gCoatL += getIBLRadiance(geometryViewDir, gCoatN, gCoat.y) * EnvironmentBRDF(gCoatN, geometryViewDir, vec3(0.04), 1.0, gCoat.y) * mix(0.3, 1.0, vS.a);
          #endif
          reflectedLight.directSpecular += gCoatL * gCoat.x;
        }` : ''}
        if (uGlow.w > 0.0) { float rim = pow(1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0), 2.5); reflectedLight.indirectDiffuse += base * rim * uGlow.w + vec3(0.05, 0.05, 0.06) * rim * uGlow.w; }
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
    P.g.setDrawRange(0, reach(P.g));
    const mesh = new THREE.Mesh(P.g, mat); mesh.position.set(...P.piv); mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.name = pn;
    root.add(mesh); root.userData.parts[pn] = mesh;
  }
  return root;
}

// Many copies of one model.
export class Fleet {
  constructor(name, max, { shadow = true } = {}) {
    const def = this.def = MODELS[name]; if (!def) throw new Error('model not loaded: ' + name);
    const g = new THREE.BufferGeometry(); g.index = def.g.index; g.boundingSphere = def.g.boundingSphere; g.setDrawRange(0, reach(def.g));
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
