// Silhouette parallax occlusion mapping.
// Each surface is a shell of real depth under its mesh. The view ray is traced through the height field,
// bending with the curvature of the surface; rays that leave the shell without touching anything are
// discarded, so outlines follow the relief. The key light is traced the same way for self-shadowing,
// and on high settings the traced point is written to the depth buffer.
import * as THREE from './three.js';
import { patch } from './shade.js';
import { tex } from './assets.js';
import { QUALITY, LEVELS } from '../../core/quality.js';

// tile: metres covered by one repeat. depth: metres between the top and bottom of the relief.
export const RELIEF = {
  sand: { tile: 3.2, depth: 0.06 }, dune: { tile: 4, depth: 0.03 }, gravel: { tile: 2.6, depth: 0.075 }, cliff: { tile: 20, depth: 1.2 },
  rock: { tile: 1, depth: 0.06 }, soil: { tile: 1.6, depth: 0.07 },
  hull: { tile: 4, depth: 0.05, metal: 1, wear: 1 }, wall: { tile: 2, depth: 0.025, metal: 1, wear: 0.6 }, deck: { tile: 2, depth: 0.015, metal: 1, wear: 1 },
  canvas: { tile: 2, depth: 0.02 }, quilt: { tile: 1, depth: 0.015 }, foil: { tile: 1, depth: 0.03, metal: 1 },
  carpet: { tile: 2, depth: 0.008 }, walnut: { tile: 2, depth: 0.015, wear: 0.5 }, plaster: { tile: 2.5, depth: 0.003 },
  concrete: { tile: 4, depth: 0.012, wear: 0.8 }, ceiling: { tile: 2.4, depth: 0.03, metal: 1 }, acoustic: { tile: 2.4, depth: 0.05 },
};

// Steps and reach per tier live in core/quality.js.
export const TRACE = LEVELS.map((l) => QUALITY[l].relief);

const f1 = (x) => (Number.isInteger(x) ? x.toFixed(1) : String(x));

// GLSL tracer over `float H(vec2 p)` returning 0..1. p and all lengths share one unit.
// The ray's height above the floor of the shell is z(t) = D - c t + 0.5 k t t.
export function tracer(T, name = 'rl', H = 'rlH') {
  return /* glsl */`
float ${name}Z(float t, float D, float c, float k){ return D - c * t + 0.5 * k * t * t; }
// x: distance along the ray, y: height there, z: 1 on a hit, 0 when the ray escapes over the horizon of the surface.
vec3 ${name}Trace(vec2 p, vec2 dir, float D, float c, float k, float tmax, float px){
  float disc = c * c - 2.0 * k * D; bool esc = disc < 0.0;
  float tEnd = esc ? 2.0 * c / k : 2.0 * D / max(c + sqrt(disc), 1e-5);
  if (tEnd > tmax) { tEnd = tmax; esc = false; }
  float n = clamp(floor(tEnd * length(dir) / max(px, 1e-6) * 0.5), ${f1(T.lo)}, ${f1(T.hi)});
  float dt = tEnd / n, t0 = 0.0, g0 = D - ${H}(p) * D, t1 = 0.0, g1 = g0;
  bool hit = g0 <= 0.0;
  if (!hit) for (int i = 1; i <= ${T.hi}; i++) {
    if (float(i) > n) break;
    t1 = dt * float(i); g1 = ${name}Z(t1, D, c, k) - ${H}(p + dir * t1) * D;
    if (g1 <= 0.0) { hit = true; break; }
    t0 = t1; g0 = g1;
  }
  if (!hit) return vec3(tEnd, max(${name}Z(tEnd, D, c, k), 0.0), esc ? 0.0 : 1.0);
  if (t1 > 0.0) {
    for (int i = 0; i < ${T.refine}; i++) {
      float tm = 0.5 * (t0 + t1), gm = ${name}Z(tm, D, c, k) - ${H}(p + dir * tm) * D;
      if (gm > 0.0) { t0 = tm; g0 = gm; } else { t1 = tm; g1 = gm; }
    }
    t1 = mix(t0, t1, clamp(g0 / max(g0 - g1, 1e-6), 0.0, 1.0));
  }
  return vec3(t1, max(${name}Z(t1, D, c, k), 0.0), 1.0);
}
// Soft visibility of a light in direction (dir, c) from the traced point.
float ${name}Shadow(vec2 p, float z, vec2 dir, float c, float D){
  ${T.shadow ? `if (c <= 0.02) return 1.0;
  float tEnd = min((D - z) / c, D * 10.0), vis = 1.0;
  for (int i = 1; i <= ${T.shadow}; i++) {
    float u = float(i) / ${f1(T.shadow)}; float t = tEnd * u * (0.4 + 0.6 * u);
    float gap = z + c * t + D * 0.02 - ${H}(p + dir * t) * D;
    vis = min(vis, clamp(1.0 + gap / (t * 0.12 + D * 0.03), 0.0, 1.0));
    if (vis <= 0.0) break;
  }
  return vis;` : 'return 1.0;'}
}
`;
}

export const DEPTH_GLSL = 'float rlDepth(float push){ float zv = vViewPosition.z * (1.0 + push); return clamp(0.5 - 0.5 * uProj.x + 0.5 * uProj.y / zv, 0.0, 1.0); }';

export async function maps(name) {
  const cap = name === 'sand' || name === 'gravel' ? 2048 : 1024; // phones keep full detail only underfoot
  const L = (s, srgb) => tex(`t/${name}${s}.webp`, { srgb, repeat: true, cap });
  const [a, n, h] = await Promise.all([L('', true), L('_n', false), L('_h', false)]);
  return { a, n, h };
}

// ------------------------------------------------------------------ surfaces mapped in metres
const cache = new Map();

// o: { color, scale (multiplies tile and depth), depth (multiplies depth), rough, metal, side, emit, emitI,
//      shape: 'flat' | 'curve' | 'box' | 'cyl', grime, sss, trans, scatter, bump, wear }
export async function surf(name, o = {}) {
  const key = name + JSON.stringify(o);
  if (cache.has(key)) return cache.get(key);
  const R = RELIEF[name], M = await maps(name);
  if (cache.has(key)) return cache.get(key);
  const scale = o.scale ?? 1, tile = R.tile * scale, depth = R.depth * scale * (o.depth ?? 1);
  const shape = o.shape || 'flat';
  const U = {
    tH: { value: M.h }, tN: { value: M.n },
    uS: { value: new THREE.Vector4(1 / tile, depth, o.bump ?? 1, o.rough ?? 1) },
    uS2: { value: new THREE.Vector4(o.metal ?? 1, o.grime ?? 0, o.wear ?? R.wear ?? 0, M.h.image.width) },
    uGrime: { value: new THREE.Color(o.grimeCol ?? 0x2a2018) },
    uCyl: { value: new THREE.Vector4(...(o.cyl || [0, 0, 1, 0])) },
  };
  if (o.beds) { U.uBeds = { value: Array.from({ length: 8 }, (_, i) => new THREE.Vector3(...(o.beds[i] || [0, 0, -9]))) }; U.uCyl.value.set(o.beds.length, o.lim, 0, 0); }
  const m = new THREE.MeshStandardMaterial({ map: M.a, color: o.color ?? 0xffffff, roughness: 1, metalness: 0, side: o.side ?? THREE.FrontSide, emissive: o.emit || 0, emissiveIntensity: o.emitI || 0 });
  patch(m, {
    key: `surf-${shape}-${R.metal ? 'm' : ''}${depth > 0 ? 'd' : ''}`, uniforms: U, sss: o.sss, trans: o.trans, scatter: o.scatter, rim: o.rim,
    build: (tier) => surface(TRACE[tier] && depth > 0 ? TRACE[tier] : null, shape, !!R.metal, tier),
  });
  m.userData.relief = { name, tile, depth, shape };
  cache.set(key, m);
  return m;
}

const COMMON = /* glsl */`
uniform sampler2D tH, tN, uWear; uniform vec4 uS, uS2, uCyl; uniform vec3 uGrime; float sEdge = 0.0;
float rlLod; vec3 sN; float sMetal = 0.0;
float rlH(vec2 p){ return textureLod(tH, p * uS.x, rlLod).g; }
`;

// Shading shared by every shape once sP (metres in the surface plane) and its frame are known.
function finish(metal, tier) {
  return /* glsl */`
  vec2 sUv = sP * uS.x, gx = sGx * uS.x, gy = sGy * uS.x;
  vec4 alb = textureGrad(map, sUv, gx, gy);
  sN = textureGrad(tN, sUv, gx, gy).xyz;
  vec4 hh = textureGrad(tH, sUv, gx, gy);
  ${metal ? 'sMetal = hh.b * uS2.x;' : ''}
  float cav = clamp((textureLod(tH, sUv, max(rlLod + 3.0, 4.0)).g - hh.g) * 2.5, 0.0, 0.7) * smoothstep(0.004, 0.02, uS.y);
  tmAO = 1.0 - cav;
  vec3 col = alb.rgb * diffuse;
  ${tier >= 1 ? `if (uS2.z > 0.0) {
    vec3 wr = textureGrad(uWear, vWP.xz * 0.37 + vWP.y * vec2(0.21, 0.33) + (sP - sP0) * 0.37, sGx * 0.4, sGy * 0.4).rgb;
    sN.z = clamp(sN.z + ((wr.r - 0.4) * 0.22 - wr.g * 0.15) * uS2.z, 0.05, 1.0);
    col *= 1.0 - wr.b * 0.18 * uS2.z;
  }` : ''}
  if (sEdge > 0.01) { // paint rubbed off exposed edges
    float en = textureGrad(uWear, sP * 2.3, sGx * 2.3, sGy * 2.3).b + textureGrad(uNoise, sP * 1.7, sGx * 1.7, sGy * 1.7).g * 0.5;
    float chip = smoothstep(0.75, 0.95, sEdge * 0.55 + en * 0.6);
    col = mix(col, vec3(0.55, 0.55, 0.56), chip * 0.8); sMetal = mix(sMetal, 0.9, chip); sN.z = mix(sN.z, 0.35, chip);
  }
  if (uS2.y > 0.0) { // dirt gathers low on walls and in hollows
    float nz = textureGrad(uNoise, (vWP.xz + vWP.y * 0.7) * 0.23, sGx * 0.23, sGy * 0.23).r;
    float low = mix(exp(-max(vWP.y, 0.0) * 2.5) * 0.9, smoothstep(0.45, 0.75, nz) * 0.6, step(0.7, abs(vWN.y)));
    float g = clamp(uS2.y * (low + cav * 0.8 + 0.1) * (0.4 + nz * 1.2), 0.0, 0.85);
    col = mix(col, uGrime, g); sN.z = mix(sN.z, 0.95, g); sMetal *= 1.0 - g;
  }
  diffuseColor.rgb = col;`;
}
const tail = (f, normal) => f
  .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(sN.z * uS.w, 0.05, 1.0);')
  .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = sMetal;')
  .replace('#include <normal_fragment_maps>', `{ vec2 xy = (sN.xy * 2.0 - 1.0) * uS.z; float z = sqrt(max(1.0 - dot(xy, xy), 0.05)); ${normal} }`)
  .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb * 2.0;');

const depthOut = (f, T) => (T?.depth ? f.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat rlPush = 0.0;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragDepth = rlPush > 0.0 ? max(rlDepth(rlPush), gl_FragCoord.z) : gl_FragCoord.z;') : f);

function surface(T, shape, metal, tier) {
  if (shape === 'box') return boxSurface(T, metal, tier);
  if (shape === 'cyl') return cylSurface(T, metal, tier);
  if (shape === 'bed') return bedSurface(T, tier);
  const curve = shape === 'curve';
  return {
    vpars: 'attribute float edge; varying float vEdge;' + (curve ? 'attribute vec4 frame; attribute float curv; varying vec4 vFrame; varying float vCurv;' : ''),
    vert: 'vEdge = edge;' + (curve ? 'vFrame = vec4(mat3(modelMatrix) * frame.xyz, frame.w); vCurv = curv;' : ''),
    pars: COMMON + 'varying float vEdge;' + (curve ? 'varying vec4 vFrame; varying float vCurv;' : '') + (T ? tracer(T) + DEPTH_GLSL : ''),
    frag: (f) => depthOut(tail(f.replace('#include <map_fragment>', `
  vec2 sP0 = vMapUv, sP = sP0, sGx = dFdx(sP0), sGy = dFdy(sP0); sEdge = vEdge * step(0.01, uS2.z);
  vec3 dpx = dFdx(vWP), dpy = dFdy(vWP);
  vec3 gN0 = normalize(vWN);
  #ifdef DOUBLE_SIDED
  if (!gl_FrontFacing) gN0 = -gN0;
  #endif
  float fp = max(length(sGx), length(sGy));
  rlLod = max(log2(max(fp * uS.x * uS2.w, 1e-6)) - 0.5, 0.0);
  ${curve ? `vec3 fT = normalize(vFrame.xyz - gN0 * dot(vFrame.xyz, gN0)); vec3 fB = cross(gN0, fT) * vFrame.w;
  #ifdef DOUBLE_SIDED
  if (!gl_FrontFacing) fB = -fB;
  #endif
  vec3 gu = fT, gv = fB;` : `vec3 fn = normalize(cross(dpx, dpy));
  vec3 r1 = cross(dpy, fn), r2 = cross(fn, dpx); float det = dot(dpx, r1); det = abs(det) < 1e-12 ? 1e-12 : det;
  vec3 gu = (r1 * sGx.x + r2 * sGy.x) / det, gv = (r1 * sGx.y + r2 * sGy.y) / det;`}
  ${T ? `{
    vec3 V = vWP - cameraPosition; float dist = length(V); V /= dist;
    float reach = uS.y * ${f1(T.reach)} * uReach + 2.0;
    float fade = 1.0 - smoothstep(reach * 0.6, reach, dist);
    float D = uS.y * fade;
    if (D > 1e-4) {
      float c = max(dot(-V, gN0), 0.0);
      vec2 dir = vec2(dot(gu, V), dot(gv, V));
      ${curve ? `float k = max(vCurv, 0.0) * (1.0 - c * c); c = max(c, 0.01);` : 'float k = 0.0; c = max(c, 0.08);'}
      vec3 h = rlTrace(sP0, dir, D, c, k, D * ${curve ? '24.0' : '12.0'}, fp);
      ${curve ? 'if (h.z < 0.5) discard;' : ''}
      sP = sP0 + dir * h.x;
      ${T.depth ? 'rlPush = h.x / dist;' : ''}
      ${T.shadow ? `float lc = dot(uKeyDir, gN0); tmShadow = mix(1.0, rlShadow(sP, h.y, vec2(dot(gu, uKeyDir), dot(gv, uKeyDir)), lc, D), fade);` : ''}
    }
  }` : ''}
  ${finish(metal, tier)}`), 'vec3 T_ = normalize(gu - gN0 * dot(gu, gN0) + 1e-9), B_ = normalize(gv - gN0 * dot(gv, gN0) + 1e-9); normal = normalize(tmToView(T_ * xy.x + B_ * xy.y + gN0 * z));'), T),
  };
}

// A long cylinder about the Z axis through uCyl.xy with radius uCyl.z, traced exactly.
function cylSurface(T, metal, tier) {
  return {
    pars: COMMON + (T ? tracer(T) + DEPTH_GLSL : ''),
    frag: (f) => depthOut(tail(f.replace('#include <map_fragment>', `
  float R = uCyl.z; vec2 q = vWP.xy - uCyl.xy; float ang = atan(q.x, q.y);
  float circ = 6.2831853 * R; float wrapK = floor(circ * uS.x + 0.5) / (circ * uS.x);
  vec2 sP0 = vec2(ang * R * wrapK, vWP.z), sP = sP0, sGx = dFdx(sP0), sGy = dFdy(sP0);
  vec3 gN0 = vec3(normalize(q), 0.0);
  float fp = max(length(sGx), length(sGy));
  rlLod = max(log2(max(fp * uS.x * uS2.w, 1e-6)) - 0.5, 0.0);
  ${T ? `{
    vec3 V = vWP - cameraPosition; float dist = length(V); V /= dist;
    float reach = uS.y * ${f1(T.reach)} * uReach + 2.0;
    float fade = 1.0 - smoothstep(reach * 0.6, reach, dist);
    float D = uS.y * fade;
    if (D > 1e-4) {
      // start exactly on the analytic cylinder
      vec3 o = cameraPosition - vec3(uCyl.xy, 0.0);
      float a = dot(V.xy, V.xy), b = dot(o.xy, V.xy), cc = dot(o.xy, o.xy) - R * R, dsc = b * b - a * cc;
      if (dsc < 0.0) discard;
      float t0 = (-b - sqrt(dsc)) / a; vec3 e = o + V * t0;
      vec2 n0 = e.xy / R; float c = max(-dot(V.xy, n0), 0.005);
      vec2 tg = vec2(n0.y, -n0.x);
      vec2 p0 = vec2(atan(n0.x, n0.y) * R * wrapK, e.z);
      vec2 dir = vec2(dot(V.xy, tg) * wrapK, V.z);
      float k = (a - c * c) / R;
      vec3 h = rlTrace(p0, dir, D, c, k, D * 30.0, fp);
      if (h.z < 0.5) discard;
      sP = p0 + dir * h.x;
      float a2 = sP.x / (R * wrapK); gN0 = vec3(sin(a2), cos(a2), 0.0);
      ${T.depth ? 'rlPush = max((t0 + h.x) / dist - 1.0, 1e-5);' : ''}
      ${T.shadow ? `vec2 tg2 = vec2(gN0.y, -gN0.x); tmShadow = mix(1.0, rlShadow(sP, h.y, vec2(dot(uKeyDir.xy, tg2) * wrapK, uKeyDir.z), dot(uKeyDir, gN0), D), fade);` : ''}
    }
  }` : ''}
  ${finish(metal, tier)}`), 'vec3 T_ = vec3(gN0.y, -gN0.x, 0.0); normal = normalize(tmToView(T_ * xy.x + vec3(0.0, 0.0, 1.0) * xy.y + gN0 * z));'), T),
  };
}

// A solid block carved from every side. Needs the attributes written by block().
function boxSurface(T, metal, tier) {
  return {
    vpars: 'attribute vec3 half_; attribute vec3 shift; varying vec3 vBP; varying vec3 vHalf; varying vec3 vShift; varying vec3 vAx; varying vec3 vAy; varying vec3 vAz;',
    vert: `vBP = position; vHalf = half_; vShift = shift;
      mat3 bm = mat3(modelMatrix);
      #ifdef USE_INSTANCING
      bm = bm * mat3(instanceMatrix);
      #endif
      vAx = bm[0]; vAy = bm[1]; vAz = bm[2];`,
    pars: COMMON + /* glsl */`
varying vec3 vBP, vHalf, vShift, vAx, vAy, vAz;
vec2 bxUv(vec3 p, int a){ p += vShift; return a == 0 ? p.zy : a == 1 ? p.xz : p.xy; }
${T ? tracer(T) + DEPTH_GLSL + /* glsl */`
// Signed clearance inside the carved block: positive in solid. ax returns the governing face.
float bxSolid(vec3 p, float D, out int ax){
  vec3 e = vHalf - abs(p); float s = 1e3; ax = 0;
  if (e.x < D) { float v = e.x - (1.0 - rlH(bxUv(p, 0))) * D; if (v < s) { s = v; ax = 0; } }
  if (e.y < D) { float v = e.y - (1.0 - rlH(bxUv(p, 1))) * D; if (v < s) { s = v; ax = 1; } }
  if (e.z < D) { float v = e.z - (1.0 - rlH(bxUv(p, 2))) * D; if (v < s) { s = v; ax = 2; } }
  if (s > 100.0) { s = min(e.x, min(e.y, e.z)); ax = e.x < e.y && e.x < e.z ? 0 : e.y < e.z ? 1 : 2; }
  return s;
}` : ''}`,
    frag: (f) => depthOut(tail(f.replace('#include <map_fragment>', `
  mat3 toW = mat3(vAx, vAy, vAz); mat3 toL = transpose(toW);
  vec3 bdx = dFdx(vBP), bdy = dFdy(vBP);
  float fp = max(length(bdx), length(bdy));
  rlLod = max(log2(max(fp * uS.x * uS2.w, 1e-6)) - 0.5, 0.0);
  vec3 e0 = vHalf - abs(vBP); int ax = e0.x < e0.y && e0.x < e0.z ? 0 : e0.y < e0.z ? 1 : 2;
  vec3 bp = vBP;
  ${T ? `vec3 V = vWP - cameraPosition; float dist = length(V); V /= dist;
  float reach = uS.y * ${f1(T.reach)} * uReach + 2.0;
  float fade = 1.0 - smoothstep(reach * 0.6, reach, dist);
  float D = min(uS.y, min(vHalf.x, min(vHalf.y, vHalf.z)) * 0.8) * fade;
  vec3 L = toL * V;
  if (D > 1e-4) {
    vec3 inv = 1.0 / (L + vec3(equal(L, vec3(0.0))) * 1e-6);
    vec3 tf = max((vHalf - vBP) * inv, (-vHalf - vBP) * inv); float tOut = min(tf.x, min(tf.y, tf.z));
    vec3 core = max(vHalf - D, 0.0);
    vec3 ta = (-core - vBP) * inv, tb = (core - vBP) * inv, tn = min(ta, tb), tx = max(ta, tb);
    float cIn = max(tn.x, max(tn.y, tn.z)), cOut = min(tx.x, min(tx.y, tx.z));
    bool solid = cIn <= cOut && cIn < tOut;
    float tEnd = min(solid ? cIn + 1e-4 : tOut, D * 24.0);
    if (!solid && tEnd < tOut) solid = true;
    float n = clamp(floor(tEnd / max(fp, 1e-6) * 0.5), ${f1(T.lo)}, ${f1(T.hi)});
    float dt = tEnd / n, t0 = 0.0, t1 = 0.0; int a1 = ax;
    float g0 = bxSolid(vBP, D, a1), g1 = g0; bool hit = g0 >= 0.0;
    if (!hit) for (int i = 1; i <= ${T.hi}; i++) {
      if (float(i) > n) break;
      t1 = dt * float(i); g1 = bxSolid(vBP + L * t1, D, a1);
      if (g1 >= 0.0) { hit = true; break; }
      t0 = t1; g0 = g1;
    }
    if (!hit && !solid) discard;
    if (hit && t1 > 0.0) {
      for (int i = 0; i < ${T.refine}; i++) { float tm = 0.5 * (t0 + t1); int am; float gm = bxSolid(vBP + L * tm, D, am); if (gm < 0.0) { t0 = tm; g0 = gm; } else { t1 = tm; g1 = gm; a1 = am; } }
      t1 = mix(t0, t1, clamp(-g0 / max(g1 - g0, 1e-6), 0.0, 1.0));
    }
    bp = vBP + L * t1; ax = a1;
    ${T.depth ? 'rlPush = t1 / dist;' : ''}
  }` : ''}
  vec3 bn = ax == 0 ? vec3(sign(bp.x), 0.0, 0.0) : ax == 1 ? vec3(0.0, sign(bp.y), 0.0) : vec3(0.0, 0.0, sign(bp.z));
  vec3 bT = ax == 0 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), bB = ax == 1 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
  vec2 sP = bxUv(bp, ax), sP0 = bxUv(vBP, ax), sGx = vec2(dot(bdx, bT), dot(bdx, bB)), sGy = vec2(dot(bdy, bT), dot(bdy, bB));
  ${T?.shadow ? `if (D > 1e-4) { vec3 l = toL * uKeyDir; float z = D - dot(vHalf - abs(bp), abs(bn)); tmShadow = mix(1.0, rlShadow(sP, z, vec2(dot(l, bT), dot(l, bB)), dot(l, bn), D), fade); }` : ''}
  ${finish(metal, tier)}`), 'normal = normalize(tmToView(toW * (bT * xy.x + bB * xy.y + bn * z)));'), T),
  };
}

// Heaped beds of soil on a floor. The heaps and their clods are one height field, traced inside a loose cover,
// so their outline against the floor is exact. uBeds: x, z, radius per heap; uCyl.x: number, y: outer limit.
export const bedHeight = (beds, lim, x, z) => {
  let e = -1; for (const [bx, bz, br] of beds) e = Math.max(e, br - Math.hypot(x - bx, z - bz));
  e = Math.min(e, lim - Math.hypot(x, z));
  return Math.min(0.1, (e + 0.2) * 0.3);
};
function bedSurface(T, tier) {
  const steps = [0, 12, 20, 32, 40][tier];
  return {
    pars: COMMON + /* glsl */`
uniform vec3 uBeds[8];
float heap(vec2 p){ float e = -1.0; for (int i = 0; i < 8; i++) { if (float(i) >= uCyl.x) break; e = max(e, uBeds[i].z - distance(p, uBeds[i].xy)); }
  e = min(e, uCyl.y - length(p)); return min(0.1, (e + 0.2) * 0.3); }
float soilAt(vec2 p){ float h = heap(p); return h + (rlH(vec2(p.x, -p.y)) - 0.5) * uS.y * smoothstep(-0.02, 0.06, h); }
${T ? DEPTH_GLSL : ''}`,
    frag: (f) => depthOut(tail(f.replace('#include <map_fragment>', `
  vec3 sp = vWP; vec2 sGx = dFdx(vWP.xz) * vec2(1.0, -1.0), sGy = dFdy(vWP.xz) * vec2(1.0, -1.0);
  float fp = max(length(sGx), length(sGy)); rlLod = max(log2(max(fp * uS.x * uS2.w, 1e-6)) - 0.5, 0.0);
  ${T ? `{
    vec3 V = vWP - cameraPosition; float dist = length(V); V /= dist;
    float tEnd = V.y < -1e-3 ? min(vWP.y / -V.y, 1.6) : 0.6; tEnd = max(tEnd, 0.0);
    float dt = tEnd / ${f1(steps)}, t0 = 0.0, t1 = 0.0, g0 = vWP.y - soilAt(vWP.xz), g1 = g0; bool hit = g0 <= 0.0;
    if (!hit) for (int i = 1; i <= ${steps}; i++) { t1 = dt * float(i); vec3 q = vWP + V * t1; g1 = q.y - soilAt(q.xz); if (g1 <= 0.0) { hit = true; break; } t0 = t1; g0 = g1; }
    if (!hit) discard;
    if (t1 > 0.0) { for (int i = 0; i < ${T.refine}; i++) { float tm = 0.5 * (t0 + t1); vec3 q = vWP + V * tm; float gm = q.y - soilAt(q.xz); if (gm > 0.0) { t0 = tm; g0 = gm; } else { t1 = tm; g1 = gm; } }
      t1 = mix(t0, t1, clamp(g0 / max(g0 - g1, 1e-6), 0.0, 1.0)); }
    sp = vWP + V * t1; if (sp.y < 0.004) discard;
    ${T.depth ? 'rlPush = t1 / dist;' : ''}
    ${T.shadow ? `float vis = 1.0; for (int i = 1; i <= ${Math.min(T.shadow, 8)}; i++) { float s = float(i) * 0.025; vec3 q = sp + uKeyDir * s + vec3(0.0, 0.004, 0.0); vis = min(vis, clamp(1.0 + (q.y - soilAt(q.xz)) / (s * 0.15 + 0.004), 0.0, 1.0)); } tmShadow = vis;` : ''}
  }` : 'if (heap(sp.xz) < 0.0) discard;'}
  float e = 0.04; vec3 gN0 = normalize(vec3(heap(sp.xz - vec2(e, 0.0)) - heap(sp.xz + vec2(e, 0.0)), 2.0 * e, heap(sp.xz - vec2(0.0, e)) - heap(sp.xz + vec2(0.0, e))));
  vec2 sP = vec2(sp.x, -sp.z), sP0 = sP;
  ${finish(false, tier)}
  tmAO *= 0.75 + 0.25 * smoothstep(0.0, 0.08, sp.y);`), 'normal = normalize(tmToView(normalize(vec3(1.0, 0.0, 0.0) - gN0 * gN0.x) * xy.x + normalize(vec3(0.0, 0.0, -1.0) + gN0 * gN0.z) * xy.y + gN0 * z));'), T),
  };
}

// Geometry for a carved block centred on its origin.
export function block(w, h, d, seed = 0) {
  const g = new THREE.BoxGeometry(w, h, d), n = g.attributes.position.count;
  const half = new Float32Array(n * 3), shift = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { half.set([w / 2, h / 2, d / 2], i * 3); shift.set([seed * 1.37, seed * 0.71, seed * 2.11], i * 3); }
  g.setAttribute('half_', new THREE.BufferAttribute(half, 3)); g.setAttribute('shift', new THREE.BufferAttribute(shift, 3));
  return g;
}

// Adds the smooth tangent frame and curvature that curved relief needs. UVs must be in metres.
export function curved(g, curv) {
  const P = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv, I = g.index.array, n = P.count;
  const t = new Float32Array(n * 3), b = new Float32Array(n * 3), cv = new Float32Array(n), cw = new Float32Array(n);
  const p = [0, 1, 2].map(() => new THREE.Vector3()), q = [0, 1, 2].map(() => new THREE.Vector3());
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3();
  for (let i = 0; i < I.length; i += 3) {
    const id = [I[i], I[i + 1], I[i + 2]];
    id.forEach((k, j) => { p[j].fromBufferAttribute(P, k); q[j].fromBufferAttribute(N, k); });
    e1.subVectors(p[1], p[0]); e2.subVectors(p[2], p[0]);
    const u1 = UV.getX(id[1]) - UV.getX(id[0]), v1 = UV.getY(id[1]) - UV.getY(id[0]), u2 = UV.getX(id[2]) - UV.getX(id[0]), v2 = UV.getY(id[2]) - UV.getY(id[0]);
    const det = u1 * v2 - u2 * v1; if (Math.abs(det) < 1e-12) continue;
    T.copy(e1).multiplyScalar(v2).addScaledVector(e2, -v1).divideScalar(det); B.copy(e2).multiplyScalar(u1).addScaledVector(e1, -u2).divideScalar(det);
    for (let j = 0; j < 3; j++) {
      const k = id[j]; t[k * 3] += T.x; t[k * 3 + 1] += T.y; t[k * 3 + 2] += T.z; b[k * 3] += B.x; b[k * 3 + 1] += B.y; b[k * 3 + 2] += B.z;
      const o = (j + 1) % 3; e1.subVectors(p[o], p[j]); const l2 = e1.lengthSq();
      if (l2 > 1e-10) { const c = e2.subVectors(q[o], q[j]).dot(e1) / l2; cv[k] += c; cv[id[o]] += c; cw[k]++; cw[id[o]]++; }
    }
  }
  const F = new Float32Array(n * 4);
  for (let k = 0; k < n; k++) {
    q[0].fromBufferAttribute(N, k); T.fromArray(t, k * 3); B.fromArray(b, k * 3);
    T.addScaledVector(q[0], -T.dot(q[0])).normalize();
    F.set([T.x, T.y, T.z, e1.crossVectors(q[0], T).dot(B) < 0 ? -1 : 1], k * 4);
    cv[k] = curv ?? (cw[k] ? Math.max(0, cv[k] / cw[k]) : 0);
  }
  g.setAttribute('frame', new THREE.BufferAttribute(F, 4)); g.setAttribute('curv', new THREE.BufferAttribute(cv, 1));
  return g;
}

// Plain painted or bare metal for frames and fittings: smudged, scratched, grained and worn at the edges.
let grain = null;
export async function loadFinish() { grain ||= await tex('t/grain.webp', { srgb: false, repeat: true }); }
export function painted(color, rough = 0.6, metal = 0, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, side: o.side ?? THREE.FrontSide });
  return patch(m, {
    key: 'painted', rim: o.rim ?? 0.15, uniforms: { tG: { value: grain }, uW: { value: new THREE.Vector2(o.wear ?? 1, o.scale ?? 1) } },
    build: (tier) => (tier === 0 ? {} : {
      vpars: 'attribute float edge; varying float vEdge; varying vec3 vFP; varying vec3 vFN;', vert: 'vEdge = edge; vFP = position; vFN = normal;',
      pars: 'uniform sampler2D uWear, tG; uniform vec2 uW; varying float vEdge; varying vec3 vFP; varying vec3 vFN;',
      frag: (f) => f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
  vec3 fa = abs(vFN); int fax = fa.x > fa.y && fa.x > fa.z ? 0 : fa.y > fa.z ? 1 : 2;
  vec2 fuv = (fax == 0 ? vFP.zy : fax == 1 ? vFP.xz : vFP.xy) * uW.y;
  vec3 wr = texture2D(uWear, fuv * 0.8 + 0.31).rgb; vec3 gr = texture2D(tG, fuv * 2.5).rgb;
  float near = (1.0 - smoothstep(8.0, 30.0, length(vViewPosition))) * uW.x;
  roughnessFactor = clamp(roughnessFactor + ((wr.r - 0.4) * 0.3 - wr.g * 0.2 + (gr.b - 0.5) * 0.1) * near, 0.05, 1.0);
  diffuseColor.rgb *= 1.0 - (wr.b * 0.2 + (gr.b - 0.5) * 0.08) * near;
  float chip = smoothstep(0.7, 0.9, vEdge * 0.6 + wr.b * 0.5 + gr.b * 0.25) * uW.x;
  chip = max(chip, wr.g * 0.4 * near);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 1.6 + 0.04, vec3(0.5), 0.5), chip);
  metalnessFactor = mix(metalnessFactor, 0.9, chip * 0.7); roughnessFactor = mix(roughnessFactor, 0.35, chip * 0.7);`)
        .replace('#include <normal_fragment_maps>', `{ vec2 g = (gr.xy * 2.0 - 1.0) * 0.25 * near; vec3 d = fax == 0 ? vec3(0.0, g.y, g.x) : fax == 1 ? vec3(g.x, 0.0, g.y) : vec3(g.x, g.y, 0.0); normal = normalize(normal + tmToView(d)); }`),
    }),
  });
}
